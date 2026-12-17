// 結果の中の保存ボタンの上に、点数の低い2項目に合わせて、楽天の本（A8.net経由のアフィリエイト）を表示する。
//
// 本を足す・入れ替える場合は、下の BOOKS だけを書き換える。
//   BOOKS.novel / BOOKS.poetry … 項目ごと（キーは、解析結果の analysis_scores のキー）
//   label … 見出しに出す項目名
//   items … 表示する本（rk() で、A8のリンクを作る）。1回の表示で、この中から1つをランダムに選ぶ。
//            本を配列 [ rk(...), rk(...) ] にすると、セットとして一緒に表示する
//
// 小説・詩・短歌・俳句については、AIが出力する弱点タグ（weakness_tags）に対応する TAGS も使う。
//   TAGS の本は BOOKS と同じ本の複製（rk() の引数は BOOKS 側と同一）。
//   タグに対応する本が無い場合は、タグの親項目（タグ名の _ より前）の BOOKS から選ぶ。
//   短歌・俳句は本が未登録のため、BOOKS / TAGS とも空のグループだけを用意してある。
//   本を登録すると、そのまま表示されるようになる。
//
// 紙書籍と電子書籍の両方がある本は、bk(紙の rk(...), 電子の rk(...)) の形で登録できる。
//   ペアで登録された本が1つでも表示される時は、おすすめ欄の上に「紙書籍／電子書籍」の
//   切り替えボタンが出る（選択は localStorage の bookRecsFormat に保存される）。
//   ペアの片方が無い本は null を渡す（例: bk(rk(...), null) は紙だけ）。選択中の形式が
//   無い本は、ある方を表示して「（電子版なし）」等の注記を添える。
//   従来の単体の rk(...) はそのまま使え、切り替えの対象にはならない。
//
// 小説については、AIが出力するジャンル（genre）に対応する GENRE_BOOKS.novel も使う。
//   GENRE_BOOKS の本も BOOKS と同じ本の複製（rk() の引数は BOOKS 側と同一）。
//   本が登録されているジャンルだけ、通常の表示に1冊追加する（重複する本は追加しない）。
//   本が未登録のジャンルは items を空にしておく（カタログ拡大時にここへ足す）。
(function () {
    'use strict';

    var A8MAT = '4BEBOX+9N3QGI+2HOM+BWGDT';
    var RAFCID = 'wsc_i_is_a9f492a7-8ef9-40e2-ab89-4bc43a1ee283';
    var THUMB = 'https://thumbnail.image.rakuten.co.jp/@0_mall/';

    // 楽天ブックス（book）と楽天Kobo（kobo）で、リンクの途中の符号が異なる
    var SHOPS = {
        book: { shop: 'book', code: 'g00q0724.2bo11c45.g00q0724.2bo12179' },
        kobo: { shop: 'rakutenkobo-ebooks', code: 'g00reb44.2bo11755.g00reb44.2bo12ad3' }
    };

    // A8が発行したリンクと同じ形のURLを作る。itemId=商品ページの番号、mobileId=スマホ用ページの番号
    function rk(kind, itemId, mobileId, thumb, pixelHost, title, author) {
        var s = SHOPS[kind];
        var redirect = 'https%3A%2F%2Fhb.afl.rakuten.co.jp%2Fhgc%2F' + s.code +
            '%2Fa26100868163_4BEBOX_9N3QGI_2HOM_BWGDT%3Fpc%3Dhttps%253A%252F%252Fitem.rakuten.co.jp%252F' +
            s.shop + '%252F' + itemId + '%252F%26m%3Dhttp%253A%252F%252Fm.rakuten.co.jp%252F' +
            s.shop + '%252Fi%252F' + mobileId + '%252F%26rafcid%3D' + RAFCID;
        return {
            href: 'https://rpx.a8.net/svt/ejp?a8mat=' + A8MAT + '&rakuten=y&a8ejpredirect=' + redirect,
            img: THUMB + thumb + '?_ex=64x64',
            pixel: 'https://' + pixelHost + '.a8.net/0.gif?a8mat=' + A8MAT,
            title: title,
            author: author,
            format: kind
        };
    }

    // 同じ本の紙版（rk('book', ...)）と電子版（rk('kobo', ...)）をペアにする。
    // 片方しか無い本は、無い方に null を渡す。render 側で、選択中の形式に合わせて表示する
    function bk(paper, ebook) {
        return { pair: true, paper: paper || null, ebook: ebook || null };
    }

    function isPair(pick) {
        return !!(pick && pick.pair);
    }

    // 紙／電子の選択状態（'paper' または 'ebook'）。初期値は localStorage、無ければ 'paper'
    var FORMAT_KEY = 'bookRecsFormat';
    var currentFormat = loadFormat();
    var lastRender = null;   // 切り替え時に再描画するための、直近の render の引数と選択結果
    var reusePicksOnRender = false;   // 次の render が「形式切り替えによる再描画」であることを示す印。
    // 切り替え時は、前回選んだ本（lastRender.picks）をそのまま使い、リンク・画像・ピクセルだけを
    // 選択中の形式のものに差し替える（本自体を選び直すと、切り替えただけで別の本に変わってしまう）

    function loadFormat() {
        try {
            var store = (typeof localStorage !== 'undefined' && localStorage) || window.localStorage;
            var v = store && store.getItem(FORMAT_KEY);
            if (v === 'ebook' || v === 'paper') { return v; }
        } catch (e) { /* 保存できない環境では紙を既定にする */ }
        return 'paper';
    }

    function saveFormat(v) {
        try {
            var store = (typeof localStorage !== 'undefined' && localStorage) || window.localStorage;
            if (store) { store.setItem(FORMAT_KEY, v); }
        } catch (e) { /* 保存できなくても切り替え自体は効かせる */ }
    }

    function setFormat(f) {
        if (f !== 'paper' && f !== 'ebook') { return; }
        currentFormat = f;
        saveFormat(f);
        if (lastRender) {
            reusePicksOnRender = true;   // 切り替えによる再描画では、前回の選択結果を使い回す
            render(lastRender.container, lastRender.kind, lastRender.scores, lastRender.extra);
        }
    }

    // ペアを、選択中の形式で解決する。選択中の形式が無い場合は、ある方と注記を返す
    function resolvePair(pair) {
        var want = currentFormat === 'ebook' ? pair.ebook : pair.paper;
        if (want) { return { book: want, note: '' }; }
        var other = currentFormat === 'ebook' ? pair.paper : pair.ebook;
        if (other) {
            return { book: other, note: currentFormat === 'ebook' ? '（電子版なし）' : '（紙版なし）' };
        }
        return { book: null, note: '' };
    }

    var BOOKS = {
        poetry: {
            metaphor: {
                label: '比喩・象徴',
                items: [
                    rk('book', '722853', '10514586', 'book/cabinet/2479/9784061492479.jpg', 'www11',
                        'メタファー思考（講談社現代新書）', '瀬戸賢一'),
                    rk('book', '12175846', '16275288', 'book/cabinet/5631/9784480015631.jpg', 'www11',
                        '比喩表現の世界 日本語のイメージを読む（筑摩選書）', '中村明')
                ]
            },
            rhythm: {
                label: 'リズム・韻律',
                items: [
                    rk('book', '1309330', '10946906', 'book/cabinet/1220/12203772.jpg', 'www11',
                        '詩の日本語（中公文庫）', '大岡信'),
                    rk('book', '16919921', '20493810', 'book/cabinet/1323/9784097251323_1_16.jpg', 'www11',
                        '二十億光年の孤独', '谷川俊太郎')
                ]
            },
            originality: {
                label: '独創性',
                items: [
                    rk('kobo', '707cf12f9f223b20a38b958dbfcc462d', '11675341', 'rakutenkobo-ebooks/cabinet/8737/2000000238737.jpg', 'www11',
                        'ランボー『地獄の季節』詩人になりたいあなたへ【電子書籍】', '野村喜和夫'),
                    rk('book', '12281767', '16399263', 'book/cabinet/2095/9784062882095_1_22.jpg', 'www10',
                        '今を生きるための現代詩（講談社現代新書）', '渡邊十絲子')
                ]
            },
            depth: {
                label: '感情の深度',
                items: [
                    rk('book', '38283', '10027133', 'book/cabinet/0098/9784005000098_1_2.jpg', 'www11',
                        '詩のこころを読む（岩波ジュニア新書）', '茨木のり子'),
                    rk('book', '16014143', '19733600', 'book/cabinet/7066/9784309417066_1_2.jpg', 'www10',
                        'きみの言い訳は最高の芸術（河出文庫）', '最果タヒ')
                ]
            },
            vocabulary: {
                label: '文章・語彙',
                items: [
                    rk('book', '15496258', '19149874', 'book/cabinet/1511/9784003121511.jpg', 'www15',
                        '詩の誕生（岩波文庫）', '大岡信'),
                    rk('book', '4390950', '12055741', 'book/cabinet/3252/9784480423252.jpg', 'www11',
                        '詩ってなんだろう（ちくま文庫）', '谷川俊太郎')
                ]
            }
        },
        novel: {
            structure: {
                label: '構成',
                items: [
                    rk('book', '6810294', '14007088', 'book/cabinet/0564/9784845910564_1_8.jpg', 'www17',
                        'SAVE THE CATの法則 本当に売れる脚本術', 'ブレイク・スナイダー'),
                    rk('kobo', 'de0ec4e365db319db777d4e64ee36057', '17630053', 'rakutenkobo-ebooks/cabinet/6960/2000006656960.jpg', 'www17',
                        'ストラクチャーから書く小説再入門【電子書籍】', 'K.M.ワイランド')
                ]
            },
            character: {
                label: 'キャラクター',
                items: [
                    rk('kobo', '6abb9f980643342385688dd644d625e9', '19307291', 'rakutenkobo-ebooks/cabinet/2934/2000008672934.jpg', 'www13',
                        'キャラクターからつくる物語創作再入門【電子書籍】', 'K.M.ワイランド'),
                    [   // 配列にした本は、セットとして、必ず一緒に表示する
                        rk('book', '14297902', '18072149', 'book/cabinet/6016/9784845916016_1_12.jpg', 'www17',
                            '性格類語辞典 ポジティブ編', 'アンジェラ・アッカーマン'),
                        rk('book', '14297903', '18072150', 'book/cabinet/6023/9784845916023_1_12.jpg', 'www13',
                            '性格類語辞典 ネガティブ編', 'アンジェラ・アッカーマン')
                    ]
                ]
            },
            writing: {
                label: '文章',
                items: [
                    rk('book', '16264018', '19964561', 'book/cabinet/9222/9784845919222_1_13.jpg', 'www13',
                        '感情類語辞典［増補改訂版］', 'アンジェラ・アッカーマン'),
                    rk('book', '16800747', '20402676', 'book/cabinet/0334/9784845920334_1_15.jpg', 'www17',
                        '文体の舵をとれ ル＝グウィンの小説教室', 'アーシュラ・K・ル＝グウィン')
                ]
            },
            originality: {
                label: '独創性',
                items: [
                    rk('book', '12445704', '16579142', 'book/cabinet/3959/9784048913959.jpg', 'www13',
                        '物語の法則 強い物語とキャラを作れるハリウッド式創作術', 'クリストファー・ボグラー＆デイビッド・マッケナ'),
                    rk('book', '16715128', '20339685', 'book/cabinet/3651/9784756253651_1_3.jpg', 'www13',
                        '物語を作る人のための 世界観設定ノート', '榎本秋')
                ]
            },
            logic: {
                label: 'ロジック',
                items: [
                    rk('kobo', 'fea35a81727e3c84a1a9b55db7cc29d6', '18375334', 'rakutenkobo-ebooks/cabinet/9908/2000007509908.jpg', 'www13',
                        'ストーリーの解剖学【電子書籍】', 'ジョン・トゥルービー'),
                    rk('book', '13396967', '17613460', 'book/cabinet/4012/9784344424012_1_3.jpg', 'www13',
                        'ミステリーの書き方（幻冬舎文庫）', '日本推理作家協会')
                ]
            }
        },
        // 短歌・俳句は本が未登録（候補のリサーチと楽天データの取得が別フェーズ）。
        // グループだけ用意しておき、本を登録すれば表示される。空の間は枠ごと出ない
        tanka: {
            structure: { label: '構成', items: [] },
            imagery: { label: '情景', items: [] },
            rhythm: { label: '調べ', items: [] },
            technique: { label: '表現技法', items: [] },
            resonance: { label: '余情・余韻', items: [] }
        },
        haiku: {
            vocabulary: { label: '言葉選び', items: [] },
            kireji: { label: '切れ字', items: [] },
            rhythm: { label: 'リズム', items: [] },
            shasei: { label: '写生・風刺', items: [] },
            yohaku: { label: '余白の美', items: [] }
        }
    };

    // 小説用の弱点タグ → 本の対応（タグは main.py の weakness_tags の固定語彙と一致させること）
    var TAGS = {
        novel: {
            structure_plot: {
                label: 'プロット',
                items: [
                    rk('book', '6810294', '14007088', 'book/cabinet/0564/9784845910564_1_8.jpg', 'www17',
                        'SAVE THE CATの法則 本当に売れる脚本術', 'ブレイク・スナイダー'),
                    rk('kobo', 'de0ec4e365db319db777d4e64ee36057', '17630053', 'rakutenkobo-ebooks/cabinet/6960/2000006656960.jpg', 'www17',
                        'ストラクチャーから書く小説再入門【電子書籍】', 'K.M.ワイランド')
                ]
            },
            structure_pacing: {
                label: 'テンポ・場面転換',
                items: [
                    rk('book', '6810294', '14007088', 'book/cabinet/0564/9784845910564_1_8.jpg', 'www17',
                        'SAVE THE CATの法則 本当に売れる脚本術', 'ブレイク・スナイダー')
                ]
            },
            structure_world: {
                label: '世界観の出し方',
                items: [
                    rk('book', '16715128', '20339685', 'book/cabinet/3651/9784756253651_1_3.jpg', 'www13',
                        '物語を作る人のための 世界観設定ノート', '榎本秋')
                ]
            },
            structure_ending: {
                label: 'オチ・伏線回収',
                items: [
                    rk('kobo', 'fea35a81727e3c84a1a9b55db7cc29d6', '18375334', 'rakutenkobo-ebooks/cabinet/9908/2000007509908.jpg', 'www13',
                        'ストーリーの解剖学【電子書籍】', 'ジョン・トゥルービー')
                ]
            },
            character_motivation: {
                label: '動機づくり',
                items: [
                    rk('kobo', '6abb9f980643342385688dd644d625e9', '19307291', 'rakutenkobo-ebooks/cabinet/2934/2000008672934.jpg', 'www13',
                        'キャラクターからつくる物語創作再入門【電子書籍】', 'K.M.ワイランド')
                ]
            },
            character_emotion: {
                label: '感情表現',
                items: [
                    rk('book', '16264018', '19964561', 'book/cabinet/9222/9784845919222_1_13.jpg', 'www13',
                        '感情類語辞典［増補改訂版］', 'アンジェラ・アッカーマン'),
                    [   // 配列にした本は、セットとして、必ず一緒に表示する
                        rk('book', '14297902', '18072149', 'book/cabinet/6016/9784845916016_1_12.jpg', 'www17',
                            '性格類語辞典 ポジティブ編', 'アンジェラ・アッカーマン'),
                        rk('book', '14297903', '18072150', 'book/cabinet/6023/9784845916023_1_12.jpg', 'www13',
                            '性格類語辞典 ネガティブ編', 'アンジェラ・アッカーマン')
                    ]
                ]
            },
            character_dialogue: {
                label: '会話の個性',
                items: [
                    [   // 配列にした本は、セットとして、必ず一緒に表示する
                        rk('book', '14297902', '18072149', 'book/cabinet/6016/9784845916016_1_12.jpg', 'www17',
                            '性格類語辞典 ポジティブ編', 'アンジェラ・アッカーマン'),
                        rk('book', '14297903', '18072150', 'book/cabinet/6023/9784845916023_1_12.jpg', 'www13',
                            '性格類語辞典 ネガティブ編', 'アンジェラ・アッカーマン')
                    ]
                ]
            },
            character_relationship: {
                label: 'キャラクターの関係性',
                items: [
                    rk('kobo', '6abb9f980643342385688dd644d625e9', '19307291', 'rakutenkobo-ebooks/cabinet/2934/2000008672934.jpg', 'www13',
                        'キャラクターからつくる物語創作再入門【電子書籍】', 'K.M.ワイランド'),
                    [   // 配列にした本は、セットとして、必ず一緒に表示する
                        rk('book', '14297902', '18072149', 'book/cabinet/6016/9784845916016_1_12.jpg', 'www17',
                            '性格類語辞典 ポジティブ編', 'アンジェラ・アッカーマン'),
                        rk('book', '14297903', '18072150', 'book/cabinet/6023/9784845916023_1_12.jpg', 'www13',
                            '性格類語辞典 ネガティブ編', 'アンジェラ・アッカーマン')
                    ]
                ]
            },
            writing_description: {
                label: '描写',
                items: [
                    rk('book', '16264018', '19964561', 'book/cabinet/9222/9784845919222_1_13.jpg', 'www13',
                        '感情類語辞典［増補改訂版］', 'アンジェラ・アッカーマン'),
                    rk('book', '16800747', '20402676', 'book/cabinet/0334/9784845920334_1_15.jpg', 'www17',
                        '文体の舵をとれ ル＝グウィンの小説教室', 'アーシュラ・K・ル＝グウィン')
                ]
            },
            writing_style: {
                label: '文体・リズム',
                items: [
                    rk('book', '16800747', '20402676', 'book/cabinet/0334/9784845920334_1_15.jpg', 'www17',
                        '文体の舵をとれ ル＝グウィンの小説教室', 'アーシュラ・K・ル＝グウィン')
                ]
            },
            writing_pov: {
                label: '視点',
                items: [
                    rk('book', '16800747', '20402676', 'book/cabinet/0334/9784845920334_1_15.jpg', 'www17',
                        '文体の舵をとれ ル＝グウィンの小説教室', 'アーシュラ・K・ル＝グウィン')
                ]
            },
            originality_setting: {
                label: '設定の新規性',
                items: [
                    rk('book', '16715128', '20339685', 'book/cabinet/3651/9784756253651_1_3.jpg', 'www13',
                        '物語を作る人のための 世界観設定ノート', '榎本秋'),
                    rk('book', '12445704', '16579142', 'book/cabinet/3959/9784048913959.jpg', 'www13',
                        '物語の法則 強い物語とキャラを作れるハリウッド式創作術', 'クリストファー・ボグラー＆デイビッド・マッケナ')
                ]
            },
            originality_theme: {
                label: 'テーマ',
                items: [
                    rk('book', '12445704', '16579142', 'book/cabinet/3959/9784048913959.jpg', 'www13',
                        '物語の法則 強い物語とキャラを作れるハリウッド式創作術', 'クリストファー・ボグラー＆デイビッド・マッケナ')
                ]
            },
            logic_consistency: {
                label: '設定の整合性',
                items: [
                    rk('kobo', 'fea35a81727e3c84a1a9b55db7cc29d6', '18375334', 'rakutenkobo-ebooks/cabinet/9908/2000007509908.jpg', 'www13',
                        'ストーリーの解剖学【電子書籍】', 'ジョン・トゥルービー')
                ]
            },
            logic_causality: {
                label: '因果関係',
                items: [
                    rk('kobo', 'fea35a81727e3c84a1a9b55db7cc29d6', '18375334', 'rakutenkobo-ebooks/cabinet/9908/2000007509908.jpg', 'www13',
                        'ストーリーの解剖学【電子書籍】', 'ジョン・トゥルービー')
                ]
            },
            logic_mystery: {
                label: 'ミステリーの仕掛け',
                items: [
                    rk('book', '13396967', '17613460', 'book/cabinet/4012/9784344424012_1_3.jpg', 'www13',
                        'ミステリーの書き方（幻冬舎文庫）', '日本推理作家協会')
                ]
            }
        },
        // 詩用の弱点タグ → 本の対応（タグは main.py の weakness_tags の固定語彙と一致させること）
        // BOOKS.poetry の各項目の2冊を、その項目の2タグへ1冊ずつ分けてある
        poetry: {
            metaphor_fresh: {
                label: '比喩の鮮度',
                items: [
                    rk('book', '722853', '10514586', 'book/cabinet/2479/9784061492479.jpg', 'www11',
                        'メタファー思考（講談社現代新書）', '瀬戸賢一')
                ]
            },
            metaphor_symbol: {
                label: '象徴・モチーフ',
                items: [
                    rk('book', '12175846', '16275288', 'book/cabinet/5631/9784480015631.jpg', 'www11',
                        '比喩表現の世界 日本語のイメージを読む（筑摩選書）', '中村明')
                ]
            },
            rhythm_flow: {
                label: '行のリズム・改行',
                items: [
                    rk('book', '16919921', '20493810', 'book/cabinet/1323/9784097251323_1_16.jpg', 'www11',
                        '二十億光年の孤独', '谷川俊太郎')
                ]
            },
            rhythm_sound: {
                label: '音の響き',
                items: [
                    rk('book', '1309330', '10946906', 'book/cabinet/1220/12203772.jpg', 'www11',
                        '詩の日本語（中公文庫）', '大岡信')
                ]
            },
            originality_viewpoint: {
                label: '視点の独自性',
                items: [
                    rk('book', '12281767', '16399263', 'book/cabinet/2095/9784062882095_1_22.jpg', 'www10',
                        '今を生きるための現代詩（講談社現代新書）', '渡邊十絲子')
                ]
            },
            originality_language: {
                label: '言葉の新規性',
                items: [
                    rk('kobo', '707cf12f9f223b20a38b958dbfcc462d', '11675341', 'rakutenkobo-ebooks/cabinet/8737/2000000238737.jpg', 'www11',
                        'ランボー『地獄の季節』詩人になりたいあなたへ【電子書籍】', '野村喜和夫')
                ]
            },
            depth_emotion: {
                label: '感情の深さ',
                items: [
                    rk('book', '38283', '10027133', 'book/cabinet/0098/9784005000098_1_2.jpg', 'www11',
                        '詩のこころを読む（岩波ジュニア新書）', '茨木のり子')
                ]
            },
            depth_thought: {
                label: '思想・テーマ',
                items: [
                    rk('book', '16014143', '19733600', 'book/cabinet/7066/9784309417066_1_2.jpg', 'www10',
                        'きみの言い訳は最高の芸術（河出文庫）', '最果タヒ')
                ]
            },
            vocabulary_choice: {
                label: '語彙の選択',
                items: [
                    rk('book', '15496258', '19149874', 'book/cabinet/1511/9784003121511.jpg', 'www15',
                        '詩の誕生（岩波文庫）', '大岡信')
                ]
            },
            vocabulary_margin: {
                label: '余白・行間',
                items: [
                    rk('book', '4390950', '12055741', 'book/cabinet/3252/9784480423252.jpg', 'www11',
                        '詩ってなんだろう（ちくま文庫）', '谷川俊太郎')
                ]
            }
        },
        // 短歌・俳句は本が未登録のため、タグのグループだけ用意してある（本を登録すれば表示される）
        tanka: {
            structure_form: { label: '一首の構造', items: [] },
            structure_flow: { label: '連作の流れ', items: [] },
            imagery_scene: { label: '情景描写', items: [] },
            imagery_emotion: { label: '感情の映像化', items: [] },
            rhythm_kugire: { label: '句切れ', items: [] },
            rhythm_onji: { label: '音数・リズム', items: [] },
            technique_hyogen: { label: '比喩・見立て', items: [] },
            technique_kotoba: { label: '口語と文語', items: [] },
            resonance_yojo: { label: '余情', items: [] },
            resonance_hibiki: { label: '言葉の響き', items: [] }
        },
        haiku: {
            vocabulary_kigo: { label: '季語の活かし方', items: [] },
            vocabulary_word: { label: '言葉選び', items: [] },
            kireji_effect: { label: '切れ字の効果', items: [] },
            kireji_ma: { label: '間・テンポ', items: [] },
            rhythm_goshichi: { label: '五七五のリズム', items: [] },
            rhythm_hacho: { label: '破調', items: [] },
            shasei_scene: { label: '写生', items: [] },
            shasei_satire: { label: '風刺・機微', items: [] },
            yohaku_cut: { label: '削ぎ落とし', items: [] },
            yohaku_imagination: { label: '想像の広がり', items: [] }
        }
    };

    // 小説用のジャンル → 本の対応（ジャンル名は main.py の genre の固定語彙と一致させること）
    // 本が未登録のジャンルは items を空にする。空のジャンルでは何も追加表示しない
    var GENRE_BOOKS = {
        novel: {
            mystery: {
                label: 'ミステリー',
                items: [
                    rk('book', '13396967', '17613460', 'book/cabinet/4012/9784344424012_1_3.jpg', 'www13',
                        'ミステリーの書き方（幻冬舎文庫）', '日本推理作家協会')
                ]
            },
            fantasy: {
                label: 'ファンタジー',
                items: [
                    rk('book', '16715128', '20339685', 'book/cabinet/3651/9784756253651_1_3.jpg', 'www13',
                        '物語を作る人のための 世界観設定ノート', '榎本秋')
                ]
            },
            romance: {
                label: '恋愛',
                items: []
            },
            sf: {
                label: 'SF',
                items: []
            },
            historical: {
                label: '歴史',
                items: []
            },
            horror: {
                label: 'ホラー',
                items: []
            },
            contemporary: {
                label: '現代',
                items: []
            },
            other: {
                label: 'その他',
                items: []
            }
        }
    };

    // 本を登録した項目だけを対象にする（本が空の項目が混ざっても、エラーにしない）
    function hasBooks(group) {
        return !!(group && group.items && group.items.length);
    }

    // 点数の低い項目を、低い順に返す。基本は count 個だが、count 番目と同点の項目は、全部含める
    // （例: 最低が3項目で同点なら3項目）。同点の中の並びは、毎回ランダム
    function weakest(kind, scores, count) {
        var table = BOOKS[kind] || {};
        var list = [];
        Object.keys(table).forEach(function (key) {
            if (!hasBooks(table[key])) { return; }
            var v = Number(scores && scores[key]);
            if (!isNaN(v)) { list.push({ key: key, score: v, r: Math.random() }); }
        });
        list.sort(function (x, y) { return x.score - y.score || x.r - y.r; });
        if (list.length <= count) { return list.map(function (x) { return x.key; }); }
        var border = list[count - 1].score;
        return list.filter(function (x) { return x.score <= border; }).map(function (x) { return x.key; });
    }

    // 「ミステリーの書き方」はジャンル固有の本なので、ミステリー作品の時だけ候補に入れる
    var MYSTERY_TITLE = 'ミステリーの書き方（幻冬舎文庫）';

    function isMysteryPick(pick) {
        var books = Array.isArray(pick) ? pick : [pick];
        return books.some(function (b) {
            if (!b) { return false; }
            if (b.title === MYSTERY_TITLE) { return true; }
            if (isPair(b)) {
                return [b.paper, b.ebook].some(function (x) { return x && x.title === MYSTERY_TITLE; });
            }
            return false;
        });
    }

    // 1冊分（ペアの場合は紙・電子の両方）のタイトルを返す。重複チェック用
    function pickTitles(b) {
        if (!b) { return []; }
        if (isPair(b)) {
            var titles = [];
            if (b.paper) { titles.push(b.paper.title); }
            if (b.ebook) { titles.push(b.ebook.title); }
            return titles;
        }
        return [b.title];
    }

    function mysteryAllowed(extra, tags) {
        if (extra && extra.genre === 'mystery') { return true; }
        return !!(tags && tags.indexOf('logic_mystery') >= 0);
    }

    // items から1つ（セットはセットのまま）ランダムに選ぶ。ミステリー本は許可時のみ候補に入れる
    function pickFromItems(items, extra, tags) {
        var pool = (items || []).filter(function (pick) {
            return !isMysteryPick(pick) || mysteryAllowed(extra, tags);
        });
        if (!pool.length) { return null; }
        var pick = pool[Math.floor(Math.random() * pool.length)];
        return Array.isArray(pick) ? pick : [pick];
    }

    // extra.weaknessTags のうち、タグ対応か親項目フォールバックで本を引けるものを、重複なく返す
    // kind を省略した場合は 'novel'（従来の呼び出しとの互換のため）
    function validTags(extra, kind) {
        kind = kind || 'novel';
        if (!extra || !Array.isArray(extra.weaknessTags)) { return []; }
        var out = [];
        extra.weaknessTags.forEach(function (tag) {
            if (typeof tag !== 'string' || out.indexOf(tag) >= 0) { return; }
            var parent = tag.split('_')[0];
            if (hasBooks((TAGS[kind] || {})[tag]) || hasBooks((BOOKS[kind] || {})[parent])) {
                out.push(tag);
            }
        });
        return out;
    }

    // 1つのタグについて { tag, label, books } を返す。タグ対応に本が無ければ親項目の BOOKS から選ぶ
    // kind を省略した場合は 'novel'（従来の呼び出しとの互換のため）
    function tagPick(tag, extra, tags, kind) {
        kind = kind || 'novel';
        var group = (TAGS[kind] || {})[tag];
        if (hasBooks(group)) {
            var books = pickFromItems(group.items, extra, tags);
            if (books) { return { tag: tag, label: group.label, books: books }; }
        }
        var parentGroup = (BOOKS[kind] || {})[tag.split('_')[0]];
        if (hasBooks(parentGroup)) {
            var fallback = pickFromItems(parentGroup.items, extra, tags);
            if (fallback) { return { tag: tag, label: parentGroup.label, books: fallback }; }
        }
        return null;
    }

    // ジャンル本の追加分 { label, caption, books } を返す（小説のみ）。
    // ジャンルに対応する本が無い場合と、選ばれた本が既に表示中（タイトル一致）の場合は null
    function genrePick(extra, picks) {
        var group = (GENRE_BOOKS.novel || {})[extra && extra.genre];
        if (!hasBooks(group)) { return null; }
        var books = pickFromItems(group.items, extra, []);
        if (!books) { return null; }
        var shownTitles = [];
        (picks || []).forEach(function (p) {
            p.books.forEach(function (b) {
                pickTitles(b).forEach(function (t) { shownTitles.push(t); });
            });
        });
        var alreadyShown = books.some(function (b) {
            return pickTitles(b).some(function (t) { return shownTitles.indexOf(t) >= 0; });
        });
        if (alreadyShown) { return null; }
        return { label: group.label, caption: '『' + group.label + '』を書くなら', books: books };
    }

    function el(tag, css, text) {
        var e = document.createElement(tag);
        if (css) { e.style.cssText = css; }
        if (text) { e.textContent = text; }
        return e;
    }

    // 本1冊分の行（リンク付き）を作る。caption が空でなければ、題名の上に小さく添える
    function bookRow(b, caption) {
        var a = el('a', 'display:flex;align-items:center;gap:12px;padding:10px;margin:0 0 8px;' +
            'border:1px solid rgba(128,128,128,0.35);border-radius:6px;background:rgba(255,255,255,0.5);' +
            'text-decoration:none;color:inherit;');
        a.href = b.href;
        a.target = '_blank';
        a.rel = 'nofollow sponsored noopener';

        var img = el('img', 'width:64px;height:auto;flex:none;');
        img.src = b.img;
        img.alt = '';
        img.loading = 'lazy';
        a.appendChild(img);

        var text = el('div', 'font-size:13px;line-height:1.5;');
        if (caption) { text.appendChild(el('div', 'font-size:11px;color:#777;', caption)); }
        text.appendChild(el('div', 'font-weight:600;', b.title));
        text.appendChild(el('div', 'font-size:11px;color:#777;margin-top:2px;', b.author));
        a.appendChild(text);

        // 表示回数を数えるための、1×1の画像（A8のコードに含まれるもの）
        var pixel = el('img');
        pixel.width = 1;
        pixel.height = 1;
        pixel.alt = '';
        pixel.src = b.pixel;
        a.appendChild(pixel);
        return a;
    }

    // container に、おすすめの本を描く。scores は analysis_scores
    // extra = { weaknessTags, genre } は任意（genre は小説のみ）。
    // 有効な weaknessTags があれば先頭2タグから1冊ずつ選ぶ。無ければ従来方式
    // （点数の低い2項目・同点は全部から1冊ずつランダム）。
    // どちらの方式でも「ミステリーの書き方」は genre が mystery の時か
    // logic_mystery タグがある時だけ候補に入れる。
    // 小説では、genre に対応するジャンル本（GENRE_BOOKS）があれば、通常の表示
    // （最大2つ）に1冊追加する。既に表示中の本は追加しない。
    // bk() のペアが表示対象に含まれる場合だけ、紙書籍／電子書籍の切り替えボタンを出す。
    // 切り替えでは、表示中の本はそのままに、リンク・画像・ピクセルだけを形式に合わせて
    // 差し替える（選び直しは、新しい解析結果を表示する通常の render の時だけ行う）。
    // 短歌・俳句は本が未登録の間、タグ・スコアどちらの方式でも何も表示されない。
    // 「紙書籍／電子書籍」の切り替えボタンを作る。押すと選択を保存して再描画する
    function formatToggle() {
        var box = el('div', 'margin:0 0 10px;');
        [['paper', '紙書籍'], ['ebook', '電子書籍']].forEach(function (pair) {
            var active = currentFormat === pair[0];
            var btn = el('button',
                'font-size:12px;padding:4px 14px;margin:0 6px 0 0;cursor:pointer;border-radius:999px;' +
                'border:1px solid rgba(128,128,128,0.55);' +
                (active
                    ? 'background:#555;color:#fff;font-weight:600;'
                    : 'background:transparent;color:inherit;'),
                pair[1]);
            btn.type = 'button';
            var f = pair[0];
            var handler = function () { setFormat(f); };
            if (btn.addEventListener) { btn.addEventListener('click', handler); } else { btn.onclick = handler; }
            box.appendChild(btn);
        });
        return box;
    }

    function render(container, kind, scores, extra) {
        container.textContent = '';
        extra = extra || {};
        // 形式切り替えによる再描画（setFormat 経由）の時だけ、前回の選択結果を使い回す。
        // 新しい解析結果の表示（通常の呼び出し）では、印は立っていないので選び直す
        var reuse = reusePicksOnRender && lastRender &&
            lastRender.container === container && lastRender.kind === kind && !!lastRender.picks;
        reusePicksOnRender = false;
        var picks = [];
        var byTags = false;

        if (reuse) {
            // 本の選択・ジャンル本の追加・重複回避などの判定結果は前回と同一になる
            picks = lastRender.picks;
            byTags = lastRender.byTags;
        } else {
            var tags = validTags(extra, kind);
            if (tags.length) {
                byTags = true;
                tags.slice(0, 2).forEach(function (tag) {
                    var p = tagPick(tag, extra, tags, kind);
                    if (p) { picks.push(p); }
                });
            }
            if (!picks.length) {
                byTags = false;
                weakest(kind, scores, 2).forEach(function (key) {
                    var group = BOOKS[kind][key];
                    var books = pickFromItems(group.items, extra, tags);
                    if (books) { picks.push({ label: group.label, books: books }); }
                });
            }
            if (kind === 'novel') {
                var g = genrePick(extra, picks);
                if (g) { picks.push(g); }
            }
        }
        lastRender = { container: container, kind: kind, scores: scores, extra: extra, picks: picks, byTags: byTags };
        if (!picks.length) { container.style.display = 'none'; return; }   // 本がなければ、枠ごと出さない

        // 結果と区別できるよう、枠で囲む
        var wrap = el('div', 'max-width:520px;margin:0 auto;padding:16px;text-align:left;' +
            'border:1px solid rgba(128,128,128,0.35);border-radius:10px;background:rgba(128,128,128,0.06);');
        wrap.appendChild(el('div', 'font-size:11px;letter-spacing:0.15em;color:#999;margin:0 0 4px;', 'PR'));
        wrap.appendChild(el('h3', 'margin:0 0 4px;font-size:16px;', '学ぶならこれ！'));
        wrap.appendChild(el('p', 'margin:0 0 10px;font-size:12px;color:#777;',
            byTags
                ? '今回の分析で見えた弱点に合わせた、おすすめの本です。'
                : '今回、点数が低かった項目に合わせた、おすすめの本です。'));

        // ペアで登録された本が1つでもあれば、紙／電子の切り替えを出す（無ければ従来通り）
        var hasPair = picks.some(function (p) {
            return p.books.some(function (b) { return isPair(b); });
        });
        if (hasPair) { wrap.appendChild(formatToggle()); }

        picks.forEach(function (p) {
            p.books.forEach(function (b, i) {
                // キャプションは、セットの先頭の本にだけ付ける
                // （通常は「〜を伸ばすなら」、ジャンル本は p.caption の「『〜』を書くなら」）
                var caption = p.caption || ('「' + p.label + '」を伸ばすなら');
                var shown = i === 0 ? caption : '';
                var book = b;
                if (isPair(b)) {
                    var resolved = resolvePair(b);
                    if (!resolved.book) { return; }   // 紙・電子どちらも無いペアは出さない
                    book = resolved.book;
                    // 選択中の形式が無い本は、ある方を出し、キャプションに注記を添える
                    if (resolved.note) { shown = shown ? shown + resolved.note : resolved.note; }
                }
                wrap.appendChild(bookRow(book, shown));
            });
        });
        container.appendChild(wrap);
        container.style.margin = '24px auto';
        container.classList.remove('hidden');
    }

    function clear(container) {
        container.textContent = '';
        container.style.cssText = '';
        if (lastRender && lastRender.container === container) { lastRender = null; }
    }

    window.BookRecommend = { render: render, clear: clear, weakest: weakest, BOOKS: BOOKS, TAGS: TAGS, GENRE_BOOKS: GENRE_BOOKS, genrePick: genrePick, tagPick: tagPick, validTags: validTags, bk: bk, rk: rk, setFormat: setFormat, getFormat: function () { return currentFormat; } };
})();
