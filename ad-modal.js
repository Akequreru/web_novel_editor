// 分析待ち時間に表示する広告モーダル（全下読みツール共通）
// - 分析開始（#loading が表示される）と同時にモーダルを開き、
//   結果（#result）が表示されたら下部ボタンを「閉じて結果を見る」に切り替える
// - 広告タグはモーダルを初めて開くときにだけ挿入し、同じページ内での再送信では
//   再読み込みせず、読み込み済みの広告をそのまま再表示する
// - デバイス判定はビューポート幅（768px以下=SP / それ以上=PC）
// - 広告が読み込めなくても（広告ブロッカー等）、モーダルの開閉とステータス表示は機能する
(function () {
    'use strict';

    var SPOT_JS_SRC = 'https://imp-adedge.i-mobile.co.jp/script/v1/spot.js?20220104';
    var PID = 85497;
    // i-mobile の広告スポット（タグの値は発行されたまま。elementid もそのまま使う）
    var SPOTS = {
        pc: [
            { mid: 596678, asid: 1958303, elementid: 'im-4dc955db9008405db380c7293a71f9f5' },
            { mid: 596678, asid: 1958305, elementid: 'im-ab3fcfcf8fe7426bb8b6eda6e958b9d0' }
        ],
        sp: [
            { mid: 596679, asid: 1958304, elementid: 'im-a6b8d210e40b47209ec0467c2d85c094' },
            { mid: 596679, asid: 1958306, elementid: 'im-fc4825c0f3534d90b9430a84c74cca64' }
        ]
    };
    var MOBILE_MAX_WIDTH = 768;

    var root = null;          // モーダルのルート要素（初回オープン時に生成）
    var statusEl = null;
    var actionBtn = null;
    var adsInserted = false;  // 広告タグを挿入済みか
    var isOpen = false;
    var sessionActive = false; // 分析セッション中か（#loading 表示〜結果表示／終了まで）
    var finished = false;      // 結果が返ってきたか

    function deviceKind() {
        var w = window.innerWidth || document.documentElement.clientWidth || 0;
        return w <= MOBILE_MAX_WIDTH ? 'sp' : 'pc';
    }

    // 広告タグの動的挿入（初回のみ）。ページ内の既存枠と同じ方式：
    // 枠divを作り、adsbyimobile へ設定を push してから spot.js を読み込む
    function insertAds() {
        if (adsInserted) return;
        adsInserted = true;
        var spots = SPOTS[deviceKind()];
        var containers = root.querySelectorAll('.admx-spot');
        spots.forEach(function (spot, i) {
            var container = containers[i];
            if (!container) return;
            var box = document.createElement('div');
            box.id = spot.elementid;
            container.appendChild(box);
            (window.adsbyimobile = window.adsbyimobile || []).push({
                pid: PID, mid: spot.mid, asid: spot.asid,
                type: 'banner', display: 'inline', elementid: spot.elementid
            });
            var s = document.createElement('script');
            s.async = true;
            s.src = SPOT_JS_SRC;
            box.appendChild(s);
        });
    }

    function build() {
        if (root) return;
        root = document.createElement('div');
        root.id = 'ad-modal';
        root.className = 'admx';
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-modal', 'true');
        root.setAttribute('aria-label', '広告');
        root.innerHTML =
            '<div class="admx-overlay"></div>' +
            '<div class="admx-card">' +
                '<button type="button" class="admx-close" aria-label="広告を閉じる">&times;</button>' +
                '<p class="admx-status">分析中です…</p>' +
                '<div class="admx-ads">' +
                    '<div class="admx-unit"><span class="admx-label">広告</span><div class="admx-spot"></div></div>' +
                    '<div class="admx-unit"><span class="admx-label">広告</span><div class="admx-spot"></div></div>' +
                '</div>' +
                '<button type="button" class="admx-action">閉じる</button>' +
            '</div>';
        document.body.appendChild(root);
        statusEl = root.querySelector('.admx-status');
        actionBtn = root.querySelector('.admx-action');
        root.querySelector('.admx-close').addEventListener('click', close);
        actionBtn.addEventListener('click', function () {
            var wasFinished = finished;
            close();
            // 結果が出たあとに閉じた場合は、結果が見える位置までスクロールする
            if (wasFinished) {
                var result = document.getElementById('result');
                if (result && typeof result.scrollIntoView === 'function') {
                    result.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
            }
        });
    }

    function setStatus(text, btnText) {
        if (statusEl) statusEl.textContent = text;
        if (actionBtn) actionBtn.textContent = btnText;
    }

    function open() {
        build();
        insertAds();
        finished = false;
        setStatus('分析中です…', '閉じる');
        root.classList.add('admx-open');
        document.documentElement.classList.add('admx-lock');
        isOpen = true;
    }

    function setDone() {
        if (!root) return;
        finished = true;
        setStatus('分析が終わりました', '閉じて結果を見る');
    }

    // エラー等で結果が出なかった場合の終了表示
    function setEnded() {
        if (!root || finished) return;
        setStatus('分析が終了しました', '閉じる');
    }

    function close() {
        if (!root) return;
        root.classList.remove('admx-open');
        document.documentElement.classList.remove('admx-lock');
        isOpen = false;
    }

    // --- ページ側の進行に合わせるフック ---
    // 各ツールの script.js は「分析開始で #loading を表示、完了で #result を表示、
    // 終了時に #loading を隠す」という共通の流れなので、その表示切替を監視する。
    function isVisible(el) {
        return !!el && !el.classList.contains('hidden');
    }

    function watch() {
        var loading = document.getElementById('loading');
        var result = document.getElementById('result');
        if (!loading || !result) return;

        function handleChange() {
            var loadingVisible = isVisible(loading);
            var resultVisible = isVisible(result);
            if (loadingVisible) {
                if (!sessionActive) {
                    sessionActive = true;
                    open();
                }
            } else if (sessionActive) {
                sessionActive = false;
                if (resultVisible) {
                    setDone();
                } else {
                    setEnded();
                }
            } else if (resultVisible && isOpen && !finished) {
                // #loading 終了と #result 表示が別タイミングで来た場合の取りこぼし防止
                setDone();
            }
        }

        var observer = new MutationObserver(handleChange);
        var opts = { attributes: true, attributeFilter: ['class'] };
        observer.observe(loading, opts);
        observer.observe(result, opts);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', watch);
    } else {
        watch();
    }

    // Escキーでも閉じられる（開いているときだけ）
    document.addEventListener('keydown', function (e) {
        if ((e.key === 'Escape' || e.key === 'Esc') && isOpen) close();
    });

    // テスト・保守用に公開
    window.AdModal = {
        open: open,
        close: close,
        setDone: setDone,
        isOpen: function () { return isOpen; },
        adsInserted: function () { return adsInserted; }
    };
})();
