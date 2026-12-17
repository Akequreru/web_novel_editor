# 「使った人の声」（感想欄）の保存層。
#
# バックエンドは環境変数で切り替える:
#   1. Supabase（本命）: SUPABASE_URL と SUPABASE_SERVICE_KEY があれば
#      PostgREST（/rest/v1/voices）で読み書きする。テーブル定義は voices_schema.sql。
#   2. JSONファイル（開発・テスト用）: VOICES_JSON_PATH が指すファイルに配列で保存する。
#   3. インメモリ: どちらも無い場合。プロセスの再起動で内容は消える（本番では使わないこと）。
#
# レコード形式（dict）:
#   id, tool, rating, name, comment, visibility ('public'/'private'),
#   status ('pending'/'held'/'approved'/'hidden'), created_at (ISO 8601)

import json
import os
import threading
import urllib.request
import urllib.error
import urllib.parse
from datetime import datetime, timezone


def _now_iso():
    return datetime.now(timezone.utc).isoformat()


def _public_view(record):
    """公開API用に、見せてよいフィールドだけに絞る。"""
    return {
        "tool": record.get("tool"),
        "rating": record.get("rating"),
        "name": record.get("name"),
        "comment": record.get("comment"),
        "created_at": record.get("created_at"),
    }


def _is_public(record):
    return record.get("status") == "approved" and record.get("visibility") == "public"


class InMemoryStore:
    """フォールバック用。プロセスの再起動で内容は消える。"""

    def __init__(self):
        self._records = []
        self._next_id = 1
        self._lock = threading.Lock()

    def add(self, record):
        with self._lock:
            record = dict(record)
            record["id"] = self._next_id
            self._next_id += 1
            record.setdefault("created_at", _now_iso())
            self._records.append(record)
            return dict(record)

    def list_all(self):
        with self._lock:
            return [dict(r) for r in reversed(self._records)]

    def list_public(self, tool=None, limit=20):
        items = [r for r in self.list_all() if _is_public(r)]
        if tool:
            items = [r for r in items if r.get("tool") == tool]
        return [_public_view(r) for r in items[:limit]]

    def update_status(self, voice_id, status):
        with self._lock:
            for r in self._records:
                if str(r.get("id")) == str(voice_id):
                    r["status"] = status
                    return dict(r)
            return None

    def delete(self, voice_id):
        with self._lock:
            before = len(self._records)
            self._records = [r for r in self._records if str(r.get("id")) != str(voice_id)]
            return len(self._records) != before


class JsonFileStore(InMemoryStore):
    """VOICES_JSON_PATH のファイルに配列で保存する開発・テスト用ストア。"""

    def __init__(self, path):
        super().__init__()
        self._path = path
        self._load()

    def _load(self):
        try:
            with open(self._path, "r", encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, list):
                self._records = data
                ids = [r.get("id") for r in data if isinstance(r.get("id"), int)]
                self._next_id = (max(ids) + 1) if ids else 1
        except (FileNotFoundError, json.JSONDecodeError):
            self._records = []

    def _save(self):
        # 書き込み途中で壊れないよう、一時ファイル経由で置き換える
        tmp_path = self._path + ".tmp"
        with open(tmp_path, "w", encoding="utf-8") as f:
            json.dump(self._records, f, ensure_ascii=False, indent=2)
        os.replace(tmp_path, self._path)

    def add(self, record):
        result = super().add(record)
        self._save()
        return result

    def update_status(self, voice_id, status):
        result = super().update_status(voice_id, status)
        if result is not None:
            self._save()
        return result

    def delete(self, voice_id):
        result = super().delete(voice_id)
        if result:
            self._save()
        return result


class SupabaseStore:
    """Supabase の PostgREST で voices テーブルを読み書きする本命ストア。"""

    def __init__(self, url, service_key):
        self._base = url.rstrip("/") + "/rest/v1/voices"
        self._headers = {
            "apikey": service_key,
            "Authorization": f"Bearer {service_key}",
            "Content-Type": "application/json",
        }

    def _request(self, method, query="", body=None, prefer=None):
        headers = dict(self._headers)
        if prefer:
            headers["Prefer"] = prefer
        data = json.dumps(body).encode("utf-8") if body is not None else None
        req = urllib.request.Request(
            self._base + query, data=data, headers=headers, method=method
        )
        with urllib.request.urlopen(req, timeout=15) as resp:
            raw = resp.read().decode("utf-8")
            return json.loads(raw) if raw else None

    def add(self, record):
        body = {k: record.get(k) for k in
                ("tool", "rating", "name", "comment", "visibility", "status")}
        rows = self._request("POST", body=body, prefer="return=representation")
        return rows[0] if rows else body

    def list_all(self):
        rows = self._request("GET", "?select=*&order=created_at.desc")
        return rows or []

    def list_public(self, tool=None, limit=20):
        query = ("?select=tool,rating,name,comment,created_at"
                 "&status=eq.approved&visibility=eq.public"
                 f"&order=created_at.desc&limit={int(limit)}")
        if tool:
            query += f"&tool=eq.{urllib.parse.quote(str(tool))}"
        rows = self._request("GET", query)
        return rows or []

    def update_status(self, voice_id, status):
        query = f"?id=eq.{urllib.parse.quote(str(voice_id))}"
        rows = self._request("PATCH", query, body={"status": status},
                             prefer="return=representation")
        return rows[0] if rows else None

    def delete(self, voice_id):
        query = f"?id=eq.{urllib.parse.quote(str(voice_id))}"
        rows = self._request("DELETE", query, prefer="return=representation")
        return bool(rows)


_store = None
_store_lock = threading.Lock()


def get_store():
    """環境変数に応じて使うストアを返す（プロセス内で1つだけ作る）。"""
    global _store
    if _store is None:
        with _store_lock:
            if _store is None:
                supabase_url = os.environ.get("SUPABASE_URL")
                supabase_key = os.environ.get("SUPABASE_SERVICE_KEY")
                json_path = os.environ.get("VOICES_JSON_PATH")
                if supabase_url and supabase_key:
                    _store = SupabaseStore(supabase_url, supabase_key)
                elif json_path:
                    _store = JsonFileStore(json_path)
                else:
                    # インメモリ: 再起動で消える。開発時のみ想定
                    _store = InMemoryStore()
    return _store


def reset_store_for_test():
    """テスト用: ストアのシングルトンを作り直す。"""
    global _store
    with _store_lock:
        _store = None
