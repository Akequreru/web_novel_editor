// 「使った人の声」（感想欄）の共有スクリプト。
//
// 公開API:
//   VoicesWidget.render(container, toolKey, opts)
//     承認済み感想を最大3件＋専用ページへのリンクを描画する。
//     toolKey が null の場合は全ツール混在。opts.limit で件数変更可。
//   VoicesWidget.renderForm(container, toolKey, opts)
//     投稿フォームを描画する。toolKey を渡すとツール固定（セレクトなし）。
//     opts.selectableTool=true の場合はツール選択セレクトを表示する。
//   VoicesWidget.renderSection(container, toolKey)
//     見出し＋投稿フォーム＋感想一覧＋リンクをまとめて描画する（ツールページ用）。
//   VoicesWidget.fetchVoices(toolKey, limit) -> Promise<Array>
//   VoicesWidget.createCard(voice) -> Element（1件分の表示要素）
//   VoicesWidget.TOOL_LABELS
(function () {
    'use strict';

    var API_URL = '/api/voices';
    var PAGE_URL = '/voices.html';

    var TOOL_LABELS = {
        novel: '小説下読みくん',
        poetry: '詩下読みくん',
        tanka: '短歌下読みくん',
        haiku: '俳句下読みくん',
        senryu: '川柳下読みくん',
        comments: 'コメント欄シミュレーション',
        consult: '構想相談くん',
        other: 'その他'
    };

    // 最低限の見た目（既存サイトの色使いに寄せたもの）。1回だけ注入する。
    var styleInjected = false;
    function injectStyle() {
        if (styleInjected) return;
        styleInjected = true;
        var css = [
            '.voices-card{border:1px solid #ddd6c9;border-radius:10px;padding:12px 14px;margin:10px 0;background:#fffdf8;text-align:left}',
            '.voices-card-head{display:flex;flex-wrap:wrap;gap:8px;align-items:baseline;margin-bottom:6px}',
            '.voices-name{font-weight:700;color:#26231f}',
            '.voices-tool{font-size:.8em;background:#f0e9dc;border-radius:999px;padding:1px 8px;color:#6b6252}',
            '.voices-stars{color:#e8643c;letter-spacing:2px}',
            '.voices-date{font-size:.8em;color:#999;margin-left:auto}',
            '.voices-comment{margin:0;white-space:pre-wrap;word-break:break-word;color:#333}',
            '.voices-empty{color:#888}',
            '.voices-more{margin-top:8px}',
            '.voices-form label{display:block;margin:10px 0 4px;font-weight:600}',
            '.voices-form input[type="text"],.voices-form textarea,.voices-form select{width:100%;box-sizing:border-box;padding:8px;border:1px solid #ccc;border-radius:6px;font:inherit}',
            '.voices-form textarea{min-height:90px}',
            '.voices-radio{display:block;font-weight:400;margin:4px 0}',
            '.voices-submit{margin-top:12px;padding:10px 22px;border:none;border-radius:8px;background:#e8643c;color:#fff;font-weight:700;cursor:pointer}',
            '.voices-submit:disabled{opacity:.5;cursor:default}',
            '.voices-error{color:#b03a2e;margin-top:8px}',
            '.voices-thanks{border:1px solid #cfe3cf;background:#f4fbf4;border-radius:10px;padding:14px}'
        ].join('\n');
        var style = document.createElement('style');
        style.textContent = css;
        document.head.appendChild(style);
    }

    function el(tag, className, text) {
        var node = document.createElement(tag);
        if (className) node.className = className;
        if (text != null) node.textContent = text;
        return node;
    }

    function starText(rating) {
        if (!rating) return '';
        var s = '';
        for (var i = 0; i < 5; i++) s += (i < rating) ? '★' : '☆';
        return s;
    }

    function dateText(iso) {
        if (!iso) return '';
        var m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
        return m ? (m[1] + '/' + m[2] + '/' + m[3]) : '';
    }

    function createCard(voice) {
        var card = el('div', 'voices-card');
        var head = el('div', 'voices-card-head');
        head.appendChild(el('span', 'voices-name', voice.name || '匿名のユーザー'));
        if (voice.rating) head.appendChild(el('span', 'voices-stars', starText(voice.rating)));
        head.appendChild(el('span', 'voices-tool', TOOL_LABELS[voice.tool] || 'その他'));
        var date = dateText(voice.created_at);
        if (date) head.appendChild(el('span', 'voices-date', date));
        card.appendChild(head);
        card.appendChild(el('p', 'voices-comment', voice.comment || ''));
        return card;
    }

    function fetchVoices(toolKey, limit) {
        var params = new URLSearchParams();
        if (toolKey) params.set('tool', toolKey);
        if (limit) params.set('limit', String(limit));
        return fetch(API_URL + '?' + params.toString())
            .then(function (res) { return res.json(); })
            .then(function (data) { return (data && data.voices) || []; });
    }

    function pageLink(toolKey, text) {
        var a = el('a', null, text);
        a.href = PAGE_URL + (toolKey ? ('?tool=' + encodeURIComponent(toolKey)) : '');
        return a;
    }

    function render(container, toolKey, opts) {
        if (!container) return;
        injectStyle();
        opts = opts || {};
        var limit = opts.limit || 3;
        container.innerHTML = '';
        var listBox = el('div', 'voices-list');
        listBox.appendChild(el('p', 'voices-empty', '読み込み中…'));
        container.appendChild(listBox);
        var more = el('p', 'voices-more');
        more.appendChild(pageLink(toolKey, '使った人の声をもっと見る・感想を書く'));
        container.appendChild(more);
        fetchVoices(toolKey, limit).then(function (voices) {
            listBox.innerHTML = '';
            if (!voices.length) {
                listBox.appendChild(el('p', 'voices-empty',
                    'まだ感想がありません。最初の感想をぜひ聞かせてください。'));
                return;
            }
            voices.forEach(function (v) { listBox.appendChild(createCard(v)); });
        }).catch(function () {
            listBox.innerHTML = '';
            listBox.appendChild(el('p', 'voices-empty', '感想を読み込めませんでした。'));
        });
    }

    function renderForm(container, toolKey, opts) {
        if (!container) return;
        injectStyle();
        opts = opts || {};
        container.innerHTML = '';

        var form = el('form', 'voices-form');
        form.setAttribute('novalidate', '');

        // ツール: 固定 or 選択式
        var toolInput;
        if (opts.selectableTool) {
            form.appendChild(el('label', null, '使ったツール'));
            toolInput = el('select');
            toolInput.name = 'tool';
            Object.keys(TOOL_LABELS).forEach(function (key) {
                var opt = document.createElement('option');
                opt.value = key;
                opt.textContent = TOOL_LABELS[key];
                toolInput.appendChild(opt);
            });
            if (toolKey && TOOL_LABELS[toolKey]) toolInput.value = toolKey;
            form.appendChild(toolInput);
        } else {
            var fixed = el('p', null, '使うツール：' + (TOOL_LABELS[toolKey] || 'その他'));
            form.appendChild(fixed);
            toolInput = el('input');
            toolInput.type = 'hidden';
            toolInput.name = 'tool';
            toolInput.value = toolKey || 'other';
            form.appendChild(toolInput);
        }

        // 星評価（任意）
        form.appendChild(el('label', null, '星評価（任意）'));
        var ratingSelect = el('select');
        ratingSelect.name = 'rating';
        [['', 'なし'], ['5', '★★★★★'], ['4', '★★★★☆'], ['3', '★★★☆☆'],
         ['2', '★★☆☆☆'], ['1', '★☆☆☆☆']].forEach(function (pair) {
            var opt = document.createElement('option');
            opt.value = pair[0];
            opt.textContent = pair[1];
            ratingSelect.appendChild(opt);
        });
        form.appendChild(ratingSelect);

        // 名前（任意）
        form.appendChild(el('label', null, 'お名前（任意）'));
        var nameInput = el('input');
        nameInput.type = 'text';
        nameInput.name = 'name';
        nameInput.maxLength = 50;
        nameInput.placeholder = '匿名のユーザー';
        form.appendChild(nameInput);

        // 感想（必須）
        form.appendChild(el('label', null, '感想'));
        var commentArea = el('textarea');
        commentArea.name = 'comment';
        commentArea.maxLength = 1000;
        commentArea.placeholder = '使ってみた感想を聞かせてください';
        form.appendChild(commentArea);

        // 公開可否
        form.appendChild(el('label', null, '公開について'));
        [['public', 'サイトに公開してもよい'], ['private', '運営だけに送る']].forEach(function (pair, idx) {
            var radioLabel = el('label', 'voices-radio');
            var radio = el('input');
            radio.type = 'radio';
            radio.name = 'visibility';
            radio.value = pair[0];
            if (idx === 0) radio.checked = true;
            radioLabel.appendChild(radio);
            radioLabel.appendChild(document.createTextNode(' ' + pair[1]));
            form.appendChild(radioLabel);
        });

        var submit = el('button', 'voices-submit', '感想を送る');
        submit.type = 'submit';
        form.appendChild(submit);
        var errorBox = el('p', 'voices-error');
        errorBox.style.display = 'none';
        form.appendChild(errorBox);

        form.addEventListener('submit', function (ev) {
            ev.preventDefault();
            errorBox.style.display = 'none';
            var comment = commentArea.value.trim();
            if (!comment) {
                errorBox.textContent = '感想を入力してください。';
                errorBox.style.display = 'block';
                return;
            }
            submit.disabled = true;
            var body = new URLSearchParams();
            body.set('tool', toolInput.value);
            if (ratingSelect.value) body.set('rating', ratingSelect.value);
            body.set('name', nameInput.value);
            body.set('comment', comment);
            var checked = form.querySelector('input[name="visibility"]:checked');
            body.set('visibility', checked ? checked.value : 'public');
            fetch(API_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: body.toString()
            }).then(function (res) {
                return res.json().then(function (data) { return { ok: res.ok, data: data }; });
            }).then(function (result) {
                if (!result.ok) {
                    throw new Error((result.data && result.data.error) || '送信に失敗しました。');
                }
                container.innerHTML = '';
                var thanks = el('div', 'voices-thanks');
                thanks.appendChild(el('p', null,
                    '投稿ありがとうございます。公開を選んだ感想は、運営の確認後に掲載されます。'));
                container.appendChild(thanks);
            }).catch(function (err) {
                submit.disabled = false;
                errorBox.textContent = err.message || '送信に失敗しました。時間をおいてお試しください。';
                errorBox.style.display = 'block';
            });
        });

        container.appendChild(form);
    }

    function renderSection(container, toolKey) {
        if (!container) return;
        injectStyle();
        container.innerHTML = '';
        container.appendChild(el('h3', null, '使ってみた感想を聞かせてください'));
        container.appendChild(el('p', null,
            'このツールを使ってみた感想をお寄せください。公開を選んだ感想は、運営の確認後に「使った人の声」として掲載されます。'));
        var formBox = el('div', 'voices-form-box');
        container.appendChild(formBox);
        renderForm(formBox, toolKey);
        container.appendChild(el('h4', null, '使った人の声'));
        var listBox = el('div', 'voices-list-box');
        container.appendChild(listBox);
        render(listBox, toolKey);
    }

    window.VoicesWidget = {
        TOOL_LABELS: TOOL_LABELS,
        render: render,
        renderForm: renderForm,
        renderSection: renderSection,
        fetchVoices: fetchVoices,
        createCard: createCard
    };
})();
