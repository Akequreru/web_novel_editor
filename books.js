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
//   短歌・俳句は一部のグループ・タグにだけ本を登録してあり、残りは空のまま。
//   本を登録すると、そのまま表示されるようになる。
//
// 紙書籍と電子書籍の両方がある本は、bk(紙の rk(...), 電子の rk(...)) の形で登録できる。
//   ペアで登録された本が1つでも表示される時は、おすすめ欄の上に「紙書籍／電子書籍」の
//   切り替えボタンが出る（選択は localStorage の bookRecsFormat に保存される）。
//   ペアの片方が無い本は null を渡す（例: bk(rk(...), null) は紙だけ）。選択中の形式が
//   無い本は、ある方を表示して「（電子版なし）」等の注記を添える。
//   従来の単体の rk(...) はそのまま使え、切り替えの対象にはならない。
//
// 短詩形については、AIが出力する形式（form）に対応する FORM_BOOKS も使う。
//   形式に専用書がある場合だけ、タグ本とは別に1冊追加する（タイトルが重複する場合は追加しない）。
//   詩は extra.form（free/prose/fixed）、俳句は extra.form（yuki/muki/jiyuritsu/hacho）、
//   短歌は extra.form に style（bungo/kogo/mixed）を渡す。
//   川柳（kind 'senryu'）は独立カテゴリで、BOOKS.senryu.general の常備枠
//   （はじめての五七五）を、タグ本と重ならない時に1冊追加する。
//
// 小説については、AIが出力するジャンル（genre）に対応する GENRE_BOOKS.novel も使う。
//   GENRE_BOOKS の本も BOOKS と同じ本の複製（rk() の引数は BOOKS 側と同一）。
//   本が登録されているジャンルだけ、通常の表示に1冊追加する（重複する本は追加しない）。
//   本が未登録のジャンルは items を空にしておく（カタログ拡大時にここへ足す）。
//
// 小説の本には、難易度の level（rk() の第8引数）を付けられる。
//   その項目の点数が低い（3以下）時は入門（'intro'）、中程度（4〜6）の時は応用（'advanced'）の
//   本を優先して出す。level を付けていない本は「中間」として、どちらの時でも候補に入る。
//   弱点タグが無い作品では、ジャンル本のプールから上級（'advanced'）の本だけを出す。
//   詩・短歌・俳句の本には付けない。
//
// 小説のジャンル本には、味付け flavor（rk() の第9引数）を付けられる。
//   AIが出力する flavors（isekai / modern_fantasy のサブ分類）と一致する本を優先して出す。
//   flavor を付けていない本は「総合本」として、味付け一致の本の次の段で候補に入る。
//   flavor は選定の内部でのみ使う（表示はしない）。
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
    // level（任意）: 'intro'＝入門・基礎、'advanced'＝実践・応用。省略した本は「中間」として扱い、
    // どちらの点数の時でも候補に入る。小説の本だけに付け、選定の内部でのみ使う（表示はしない）
    // flavor（任意）: ジャンル本の味付け（isekai / modern_fantasy のサブ分類）。小説のジャンル本
    // だけに付け、選定の内部でのみ使う（表示はしない）
    function rk(kind, itemId, mobileId, thumb, pixelHost, title, author, level, flavor) {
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
            format: kind,
            level: level || null,
            flavor: flavor || null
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
                        '詩の日本語（中公文庫）', '大岡信')
                ]
            },
            originality: {
                label: '独創性',
                items: [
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
                        'SAVE THE CATの法則 本当に売れる脚本術', 'ブレイク・スナイダー', 'intro'),
                    rk('kobo', 'de0ec4e365db319db777d4e64ee36057', '17630053', 'rakutenkobo-ebooks/cabinet/6960/2000006656960.jpg', 'www17',
                        'ストラクチャーから書く小説再入門【電子書籍】', 'K.M.ワイランド', 'intro'),
                    bk(rk('book', '15728150', '19422308', 'book/cabinet/7204/9784845917204_1_3.jpg', 'www19',
                            'ストーリー ロバート・マッキーが教える物語の基本と原則', 'ロバート・マッキー（越前敏弥訳）', 'advanced'),
                       rk('kobo', 'edc0fe3ffa993fd4aec0eb12332697e5', '18286369', 'rakutenkobo-ebooks/cabinet/1508/2000007381508.jpg', 'www19',
                            'ストーリー ロバート・マッキーが教える物語の基本と原則', 'ロバート・マッキー（越前敏弥訳）', 'advanced'))
                ]
            },
            character: {
                label: 'キャラクター',
                items: [
                    rk('kobo', '6abb9f980643342385688dd644d625e9', '19307291', 'rakutenkobo-ebooks/cabinet/2934/2000008672934.jpg', 'www13',
                        'キャラクターからつくる物語創作再入門【電子書籍】', 'K.M.ワイランド'),
                    [   // 配列にした本は、セットとして、必ず一緒に表示する
                        rk('book', '14297902', '18072149', 'book/cabinet/6016/9784845916016_1_12.jpg', 'www17',
                            '性格類語辞典 ポジティブ編', 'アンジェラ・アッカーマン', 'intro'),
                        rk('book', '14297903', '18072150', 'book/cabinet/6023/9784845916023_1_12.jpg', 'www13',
                            '性格類語辞典 ネガティブ編', 'アンジェラ・アッカーマン', 'intro')
                    ],
                    bk(rk('book', '17275876', '20763353', 'book/cabinet/1287/9784845921287_1_6.jpg', 'www19',
                            'キャラクター 登場人物の本質と創作の技法', 'ロバート・マッキー（越前敏弥訳）', 'advanced'),
                       null)
                ]
            },
            writing: {
                label: '文章',
                items: [
                    rk('book', '16264018', '19964561', 'book/cabinet/9222/9784845919222_1_13.jpg', 'www13',
                        '感情類語辞典［増補改訂版］', 'アンジェラ・アッカーマン', 'intro'),
                    rk('book', '16800747', '20402676', 'book/cabinet/0334/9784845920334_1_15.jpg', 'www17',
                        '文体の舵をとれ ル＝グウィンの小説教室', 'アーシュラ・K・ル＝グウィン', 'advanced')
                ]
            },
            originality: {
                label: '独創性',
                items: [
                    rk('book', '12445704', '16579142', 'book/cabinet/3959/9784048913959.jpg', 'www13',
                        '物語の法則 強い物語とキャラを作れるハリウッド式創作術', 'クリストファー・ボグラー＆デイビッド・マッケナ', 'intro'),
                    rk('book', '16715128', '20339685', 'book/cabinet/3651/9784756253651_1_3.jpg', 'www13',
                        '物語を作る人のための 世界観設定ノート', '榎本秋', 'intro'),
                    bk(rk('book', '15018558', '18638422', 'book/cabinet/1364/9784121801364.jpg', 'www14',
                            '発想法 改版', '川喜田二郎', 'advanced'),
                       rk('kobo', 'cd48694c8ace3f10b28edda0db262924', '18141517', 'rakutenkobo-ebooks/cabinet/6255/2000007226255.jpg', 'www19',
                            '発想法 改版', '川喜田二郎', 'advanced'))
                ]
            },
            logic: {
                label: 'ロジック',
                items: [
                    rk('kobo', 'fea35a81727e3c84a1a9b55db7cc29d6', '18375334', 'rakutenkobo-ebooks/cabinet/9908/2000007509908.jpg', 'www13',
                        'ストーリーの解剖学【電子書籍】', 'ジョン・トゥルービー', 'advanced'),
                    rk('book', '13396967', '17613460', 'book/cabinet/4012/9784344424012_1_3.jpg', 'www13',
                        'ミステリーの書き方（幻冬舎文庫）', '日本推理作家協会', 'intro')
                ]
            }
        },
        // 短歌・俳句は、まず一部のグループにだけ本を登録してある。
        // 本が空のグループは枠ごと出ない
        tanka: {
            structure: {
                label: '構成',
                items: [
                    bk(rk('book', '1711115', '11298343', 'book/cabinet/1061/10610083.jpg', 'www19',
                            '考える短歌', '俵万智'),
                       rk('kobo', '8da495a65605306f9d1f87139415a5ae', '11569825', 'rakutenkobo-ebooks/cabinet/0646/2000000120646.jpg', 'www19',
                            '考える短歌', '俵万智')),
                    bk(rk('book', '17686256', '21109195', 'book/cabinet/2866/9784140162866_1_4.jpg', 'www19',
                            'NHK短歌 シン・短歌入門', '笹公人'),
                       rk('kobo', '05bb77c8e6103c0290e069cc6c4b9fe9', '23021807', 'rakutenkobo-ebooks/cabinet/4161/2000014234161.jpg', 'www19',
                            'NHK短歌 シン・短歌入門', '笹公人'))
                ]
            },
            imagery: { label: '情景', items: [] },
            rhythm: { label: '調べ', items: [] },
            technique: {
                label: '表現技法',
                items: [
                    bk(rk('book', '12207187', '16306487', 'book/cabinet/5111/9784106105111.jpg', 'www14',
                            '短歌のレシピ', '俵万智'),
                       rk('kobo', '409cbed6e5c43a4cbf09261690982735', '11578155', 'rakutenkobo-ebooks/cabinet/8910/2000000138910.jpg', 'www14',
                            '短歌のレシピ', '俵万智'))
                ]
            },
            resonance: { label: '余情・余韻', items: [] }
        },
        haiku: {
            vocabulary: { label: '言葉選び', items: [] },
            kireji: {
                label: '切れ字',
                items: [
                    bk(rk('book', '17337036', '20814270', 'book/cabinet/7409/9784044007409_1_22.jpg', 'www19',
                            '実作俳句入門', '藤田湘子'),
                       rk('kobo', '8fc8589234d431e68f48a37aea291186', '21802888', 'rakutenkobo-ebooks/cabinet/3136/2000012223136.jpg', 'www14',
                            '実作俳句入門', '藤田湘子')),
                    bk(rk('book', '11579837', '15776035', 'book/cabinet/6014/9784046526014.jpg', 'www19',
                            '一億人の「切れ」入門', '長谷川櫂'),
                       rk('kobo', '41bd3a4f00aa34b99b356e71034cda08', '11617449', 'rakutenkobo-ebooks/cabinet/3755/2000000183755.jpg', 'www19',
                            '一億人の「切れ」入門', '長谷川櫂'))
                ]
            },
            rhythm: { label: 'リズム', items: [] },
            shasei: { label: '写生・風刺', items: [] },
            yohaku: { label: '余白の美', items: [] }
        },
        // 川柳は独立カテゴリ。グループキーは川柳の analysis_scores のキーと一致させる。
        // general はスコア連動ではなく、タグ外の常備枠（はじめての五七五）用
        senryu: {
            satire: {
                label: '穿ち',
                items: [
                    rk('book', '16531385', '20190248', 'book/cabinet/0445/9784823710445.jpg', 'www19',
                        '添削から学ぶ川柳上達法', '三上博史'),
                    bk(rk('book', '17664446', '21091737', 'book/cabinet/8490/9784780428490_1_2.jpg', 'www14',
                            '川柳入門 表現のコツ50 新装改訂版', '杉山昌善 監修'),
                       rk('kobo', '32aa6236b64b3933a2881b291a8c12db', '23061310', 'rakutenkobo-ebooks/cabinet/1689/2000014281689.jpg', 'www19',
                            '川柳入門 表現のコツ50 新装改訂版', '杉山昌善 監修'))
                ]
            },
            humor: {
                label: 'おかしみ',
                items: [
                    bk(rk('book', '17664446', '21091737', 'book/cabinet/8490/9784780428490_1_2.jpg', 'www14',
                            '川柳入門 表現のコツ50 新装改訂版', '杉山昌善 監修'),
                       rk('kobo', '32aa6236b64b3933a2881b291a8c12db', '23061310', 'rakutenkobo-ebooks/cabinet/1689/2000014281689.jpg', 'www19',
                            '川柳入門 表現のコツ50 新装改訂版', '杉山昌善 監修')),
                    bk(rk('book', '17118404', '20642629', 'book/cabinet/0181/9784752240181_1_76.jpg', 'www19',
                            '魔法の文芸ー川柳を学ぶ', '江畑哲男'),
                       rk('kobo', '2dc17bc9422d32f698af42a998400840', '22242114', 'rakutenkobo-ebooks/cabinet/7546/2000012817546.jpg', 'www14',
                            '魔法の文芸ー川柳を学ぶ', '江畑哲男'))
                ]
            },
            karumi: {
                label: '軽み',
                items: [
                    bk(rk('book', '17118404', '20642629', 'book/cabinet/0181/9784752240181_1_76.jpg', 'www19',
                            '魔法の文芸ー川柳を学ぶ', '江畑哲男'),
                       rk('kobo', '2dc17bc9422d32f698af42a998400840', '22242114', 'rakutenkobo-ebooks/cabinet/7546/2000012817546.jpg', 'www14',
                            '魔法の文芸ー川柳を学ぶ', '江畑哲男')),
                    rk('book', '16531385', '20190248', 'book/cabinet/0445/9784823710445.jpg', 'www19',
                        '添削から学ぶ川柳上達法', '三上博史')
                ]
            },
            observation: {
                label: '観察',
                items: [
                    bk(rk('book', '17664446', '21091737', 'book/cabinet/8490/9784780428490_1_2.jpg', 'www14',
                            '川柳入門 表現のコツ50 新装改訂版', '杉山昌善 監修'),
                       rk('kobo', '32aa6236b64b3933a2881b291a8c12db', '23061310', 'rakutenkobo-ebooks/cabinet/1689/2000014281689.jpg', 'www19',
                            '川柳入門 表現のコツ50 新装改訂版', '杉山昌善 監修')),
                    bk(rk('book', '17733649', '21148339', 'book/cabinet/3969/9784865283969_1_2.jpg', 'www19',
                            '宇宙人のためのせんりゅう入門', '暮田真名'),
                       rk('kobo', '0d11f4e7435f393eb114510671e8b372', '23022757', 'rakutenkobo-ebooks/cabinet/5314/2000014235314.jpg', 'www14',
                            '宇宙人のためのせんりゅう入門', '暮田真名'))
                ]
            },
            technique: {
                label: '言葉と定型',
                items: [
                    bk(rk('book', '17118404', '20642629', 'book/cabinet/0181/9784752240181_1_76.jpg', 'www19',
                            '魔法の文芸ー川柳を学ぶ', '江畑哲男'),
                       rk('kobo', '2dc17bc9422d32f698af42a998400840', '22242114', 'rakutenkobo-ebooks/cabinet/7546/2000012817546.jpg', 'www14',
                            '魔法の文芸ー川柳を学ぶ', '江畑哲男')),
                    rk('book', '16772968', '20383216', 'book/cabinet/9795/9784309029795_1_5.jpg', 'www14',
                        'いちばんやさしい！楽しい！シルバー川柳入門（新装版）', '水野タケシ')
                ]
            },
            general: {
                label: '川柳の基本',
                items: [
                    bk(rk('book', '17087245', '20617545', 'book/cabinet/6250/9784780426250_1_4.jpg', 'www14',
                            'はじめての五七五 違いがわかる「俳句・川柳」上達のポイント 新装版', '上野貴子・江畑哲男 監修'),
                       rk('kobo', '2a0ea098eb543245bcecffc0d3e02b9c', '21229216', 'rakutenkobo-ebooks/cabinet/6617/2000011236617.jpg', 'www19',
                            'はじめての五七五 違いがわかる「俳句・川柳」上達のポイント 新装版', '上野貴子・江畑哲男 監修'))
                ]
            }
        }
    };

    // 小説用の弱点タグ → 本の対応（タグは main.py の weakness_tags の固定語彙と一致させること）
    var TAGS = {
        novel: {
            structure_plot: {
                label: 'プロット',
                items: [
                    rk('book', '6810294', '14007088', 'book/cabinet/0564/9784845910564_1_8.jpg', 'www17',
                        'SAVE THE CATの法則 本当に売れる脚本術', 'ブレイク・スナイダー', 'intro'),
                    rk('kobo', 'de0ec4e365db319db777d4e64ee36057', '17630053', 'rakutenkobo-ebooks/cabinet/6960/2000006656960.jpg', 'www17',
                        'ストラクチャーから書く小説再入門【電子書籍】', 'K.M.ワイランド', 'intro'),
                    bk(rk('book', '15728150', '19422308', 'book/cabinet/7204/9784845917204_1_3.jpg', 'www19',
                            'ストーリー ロバート・マッキーが教える物語の基本と原則', 'ロバート・マッキー（越前敏弥訳）', 'advanced'),
                       rk('kobo', 'edc0fe3ffa993fd4aec0eb12332697e5', '18286369', 'rakutenkobo-ebooks/cabinet/1508/2000007381508.jpg', 'www19',
                            'ストーリー ロバート・マッキーが教える物語の基本と原則', 'ロバート・マッキー（越前敏弥訳）', 'advanced')),
                    bk(rk('book', '12404817', '16538296', 'book/cabinet/3107/9784845913107.jpg', 'www19',
                            'アウトラインから書く小説再入門', 'K.M.ワイランド', 'intro'),
                       rk('kobo', 'ddba723030d8396fb1f637d038078326', '17630062', 'rakutenkobo-ebooks/cabinet/6471/2000006656471.jpg', 'www19',
                            'アウトラインから書く小説再入門', 'K.M.ワイランド', 'intro'))
                ]
            },
            structure_pacing: {
                label: 'テンポ・場面転換',
                items: [
                    rk('book', '6810294', '14007088', 'book/cabinet/0564/9784845910564_1_8.jpg', 'www17',
                        'SAVE THE CATの法則 本当に売れる脚本術', 'ブレイク・スナイダー', 'intro'),
                    bk(rk('book', '18298540', '21667273', 'book/cabinet/2192/9784534062192_1_2.jpg', 'www14',
                            'シナリオ・センター式 物語のみがき方', '新井一樹'),
                       rk('kobo', '7ef23248e38d30d19a37160a4f8ecf87', '25513620', 'rakutenkobo-ebooks/cabinet/2401/2000018852401.jpg', 'www19',
                            'シナリオ・センター式 物語のみがき方', '新井一樹'))
                ]
            },
            structure_world: {
                label: '世界観の出し方',
                items: [
                    rk('book', '16715128', '20339685', 'book/cabinet/3651/9784756253651_1_3.jpg', 'www13',
                        '物語を作る人のための 世界観設定ノート', '榎本秋', 'intro'),
                    bk(rk('book', '16461283', '20133397', 'book/cabinet/9784/9784299009784.jpg', 'www19',
                            'クリエイターのためのファンタジー世界構築教典', '宮永忠将'),
                       rk('kobo', '961d0665e1193265b546b308356017ab', '19500539', 'rakutenkobo-ebooks/cabinet/5375/2000008905375.jpg', 'www19',
                            'クリエイターのためのファンタジー世界構築教典', '宮永忠将'))
                ]
            },
            structure_ending: {
                label: 'オチ・伏線回収',
                items: [
                    rk('kobo', 'fea35a81727e3c84a1a9b55db7cc29d6', '18375334', 'rakutenkobo-ebooks/cabinet/9908/2000007509908.jpg', 'www13',
                        'ストーリーの解剖学【電子書籍】', 'ジョン・トゥルービー', 'advanced'),
                    bk(rk('book', '12404817', '16538296', 'book/cabinet/3107/9784845913107.jpg', 'www19',
                            'アウトラインから書く小説再入門', 'K.M.ワイランド', 'intro'),
                       rk('kobo', 'ddba723030d8396fb1f637d038078326', '17630062', 'rakutenkobo-ebooks/cabinet/6471/2000006656471.jpg', 'www19',
                            'アウトラインから書く小説再入門', 'K.M.ワイランド', 'intro')),
                    bk(rk('book', '18506771', '21850869', 'book/cabinet/3682/9784537223682_1_3.jpg', 'www19',
                            'ミステリが最強の文芸である “世界でいちばん”のトリック技法', '杉井光', 'advanced'),
                       rk('kobo', 'ac3c061e03823d1189e31f47d58bd9ac', '25892411', 'rakutenkobo-ebooks/cabinet/0814/2000019550814.jpg', 'www14',
                            'ミステリが最強の文芸である “世界でいちばん”のトリック技法', '杉井光', 'advanced'))
                ]
            },
            character_motivation: {
                label: '動機づくり',
                items: [
                    rk('kobo', '6abb9f980643342385688dd644d625e9', '19307291', 'rakutenkobo-ebooks/cabinet/2934/2000008672934.jpg', 'www13',
                        'キャラクターからつくる物語創作再入門【電子書籍】', 'K.M.ワイランド'),
                    bk(rk('book', '14426279', '18173682', 'book/cabinet/6085/9784845916085_1_8.jpg', 'www19',
                            '脳が読みたくなるストーリーの書き方', 'リサ・クロン（府川由美恵訳）', 'advanced'),
                       rk('kobo', 'a468d14cb135363785c40bc84948a01e', '18375318', 'rakutenkobo-ebooks/cabinet/9903/2000007509903.jpg', 'www14',
                            '脳が読みたくなるストーリーの書き方', 'リサ・クロン（府川由美恵訳）', 'advanced'))
                ]
            },
            character_emotion: {
                label: '感情表現',
                items: [
                    rk('book', '16264018', '19964561', 'book/cabinet/9222/9784845919222_1_13.jpg', 'www13',
                        '感情類語辞典［増補改訂版］', 'アンジェラ・アッカーマン', 'intro'),
                    [   // 配列にした本は、セットとして、必ず一緒に表示する
                        rk('book', '14297902', '18072149', 'book/cabinet/6016/9784845916016_1_12.jpg', 'www17',
                            '性格類語辞典 ポジティブ編', 'アンジェラ・アッカーマン', 'intro'),
                        rk('book', '14297903', '18072150', 'book/cabinet/6023/9784845916023_1_12.jpg', 'www13',
                            '性格類語辞典 ネガティブ編', 'アンジェラ・アッカーマン', 'intro')
                    ],
                    bk(rk('book', '13858417', '17874899', 'book/cabinet/5828/9784845915828_1_8.jpg', 'www19',
                            '「感情」から書く脚本術', 'カール・イグレシアス（島内哲朗訳）', 'advanced'),
                       rk('kobo', '10f02e4ba3e8383faf1685c6935c7ef5', '17630064', 'rakutenkobo-ebooks/cabinet/6467/2000006656467.jpg', 'www19',
                            '「感情」から書く脚本術', 'カール・イグレシアス（島内哲朗訳）', 'advanced'))
                ]
            },
            character_dialogue: {
                label: '会話の個性',
                items: [
                    [   // 配列にした本は、セットとして、必ず一緒に表示する
                        rk('book', '14297902', '18072149', 'book/cabinet/6016/9784845916016_1_12.jpg', 'www17',
                            '性格類語辞典 ポジティブ編', 'アンジェラ・アッカーマン', 'intro'),
                        rk('book', '14297903', '18072150', 'book/cabinet/6023/9784845916023_1_12.jpg', 'www13',
                            '性格類語辞典 ネガティブ編', 'アンジェラ・アッカーマン', 'intro')
                    ],
                    bk(rk('book', '15179848', '18826790', 'book/cabinet/6290/9784845916290_1_6.jpg', 'www19',
                            'ダイアローグ 小説・演劇・映画・テレビドラマで効果的な会話を生みだす方法', 'ロバート・マッキー（越前敏弥訳）', 'advanced'),
                       rk('kobo', '018462bd681e3fed951f758c31090db9', '18567287', 'rakutenkobo-ebooks/cabinet/0809/2000007740809.jpg', 'www14',
                            'ダイアローグ 小説・演劇・映画・テレビドラマで効果的な会話を生みだす方法', 'ロバート・マッキー（越前敏弥訳）', 'advanced'))
                ]
            },
            character_relationship: {
                label: 'キャラクターの関係性',
                items: [
                    rk('kobo', '6abb9f980643342385688dd644d625e9', '19307291', 'rakutenkobo-ebooks/cabinet/2934/2000008672934.jpg', 'www13',
                        'キャラクターからつくる物語創作再入門【電子書籍】', 'K.M.ワイランド'),
                    [   // 配列にした本は、セットとして、必ず一緒に表示する
                        rk('book', '14297902', '18072149', 'book/cabinet/6016/9784845916016_1_12.jpg', 'www17',
                            '性格類語辞典 ポジティブ編', 'アンジェラ・アッカーマン', 'intro'),
                        rk('book', '14297903', '18072150', 'book/cabinet/6023/9784845916023_1_12.jpg', 'www13',
                            '性格類語辞典 ネガティブ編', 'アンジェラ・アッカーマン', 'intro')
                    ],
                    bk(rk('book', '17275876', '20763353', 'book/cabinet/1287/9784845921287_1_6.jpg', 'www19',
                            'キャラクター 登場人物の本質と創作の技法', 'ロバート・マッキー（越前敏弥訳）', 'advanced'),
                       null)
                ]
            },
            writing_description: {
                label: '描写',
                items: [
                    rk('book', '16264018', '19964561', 'book/cabinet/9222/9784845919222_1_13.jpg', 'www13',
                        '感情類語辞典［増補改訂版］', 'アンジェラ・アッカーマン', 'intro'),
                    rk('book', '16800747', '20402676', 'book/cabinet/0334/9784845920334_1_15.jpg', 'www17',
                        '文体の舵をとれ ル＝グウィンの小説教室', 'アーシュラ・K・ル＝グウィン', 'advanced'),
                    bk(rk('book', '14905498', '18574627', 'book/cabinet/6238/9784845916238_1_13.jpg', 'www19',
                            '場面設定類語辞典', 'アンジェラ・アッカーマン、ベッカ・パグリッシ', 'intro'),
                       rk('kobo', '9260816c00fc30a1971fe966cfc83333', '17629938', 'rakutenkobo-ebooks/cabinet/6745/2000006656745.jpg', 'www14',
                            '場面設定類語辞典', 'アンジェラ・アッカーマン、ベッカ・パグリッシ', 'intro')),
                    bk(rk('book', '17469618', '20927804', 'book/cabinet/1169/9784537221169_1_9.jpg', 'www14',
                            'プロの小説家が教える クリエイターのための語彙力図鑑', '秀島迅', 'intro'),
                       rk('kobo', '2ea2675d536e3bdeaad5d773684a1b07', '22197261', 'rakutenkobo-ebooks/cabinet/3757/2000012753757.jpg', 'www19',
                            'プロの小説家が教える クリエイターのための語彙力図鑑', '秀島迅', 'intro'))
                ]
            },
            writing_style: {
                label: '文体・リズム',
                items: [
                    rk('book', '16800747', '20402676', 'book/cabinet/0334/9784845920334_1_15.jpg', 'www17',
                        '文体の舵をとれ ル＝グウィンの小説教室', 'アーシュラ・K・ル＝グウィン', 'advanced'),
                    bk(rk('book', '18413539', '21773360', 'book/cabinet/1624/9784801401624_1_37.jpg', 'www19',
                            '文体のひみつ なぜあの人の文章はつい読んでしまうのか？', '三宅香帆', 'intro'),
                       rk('kobo', '557d607d21323d488a2152ea009b3fa7', '25698715', 'rakutenkobo-ebooks/cabinet/1255/2000019291255.jpg', 'www14',
                            '文体のひみつ なぜあの人の文章はつい読んでしまうのか？', '三宅香帆', 'intro'))
                ]
            },
            writing_pov: {
                label: '視点',
                items: [
                    rk('book', '16800747', '20402676', 'book/cabinet/0334/9784845920334_1_15.jpg', 'www17',
                        '文体の舵をとれ ル＝グウィンの小説教室', 'アーシュラ・K・ル＝グウィン', 'advanced'),
                    bk(rk('book', '18485830', '21832584', 'book/cabinet/6367/9784847076367_1_5.jpg', 'www14',
                            '1冊目に読みたい小説の書き方の教科書', '額賀澪', 'intro'),
                       rk('kobo', 'fc4484b4bf4b343199f8fa50d76e3508', '26099990', 'rakutenkobo-ebooks/cabinet/3909/2000019913909.jpg', 'www14',
                            '1冊目に読みたい小説の書き方の教科書', '額賀澪', 'intro'))
                ]
            },
            originality_setting: {
                label: '設定の新規性',
                items: [
                    rk('book', '16715128', '20339685', 'book/cabinet/3651/9784756253651_1_3.jpg', 'www13',
                        '物語を作る人のための 世界観設定ノート', '榎本秋', 'intro'),
                    rk('book', '12445704', '16579142', 'book/cabinet/3959/9784048913959.jpg', 'www13',
                        '物語の法則 強い物語とキャラを作れるハリウッド式創作術', 'クリストファー・ボグラー＆デイビッド・マッケナ', 'intro'),
                    bk(rk('book', '15018558', '18638422', 'book/cabinet/1364/9784121801364.jpg', 'www14',
                            '発想法 改版', '川喜田二郎', 'advanced'),
                       rk('kobo', 'cd48694c8ace3f10b28edda0db262924', '18141517', 'rakutenkobo-ebooks/cabinet/6255/2000007226255.jpg', 'www19',
                            '発想法 改版', '川喜田二郎', 'advanced'))
                ]
            },
            originality_theme: {
                label: 'テーマ',
                items: [
                    rk('book', '12445704', '16579142', 'book/cabinet/3959/9784048913959.jpg', 'www13',
                        '物語の法則 強い物語とキャラを作れるハリウッド式創作術', 'クリストファー・ボグラー＆デイビッド・マッケナ', 'intro'),
                    bk(rk('book', '16980182', '20537367', 'book/cabinet/1119/9784845921119_1_6.jpg', 'www19',
                            'テーマからつくる物語創作再入門', 'K.M.ワイランド'),
                       rk('kobo', '42b996c9e02d31cda9c3474676622305', '21247316', 'rakutenkobo-ebooks/cabinet/6063/2000011266063.jpg', 'www19',
                            'テーマからつくる物語創作再入門', 'K.M.ワイランド'))
                ]
            },
            logic_consistency: {
                label: '設定の整合性',
                items: [
                    rk('kobo', 'fea35a81727e3c84a1a9b55db7cc29d6', '18375334', 'rakutenkobo-ebooks/cabinet/9908/2000007509908.jpg', 'www13',
                        'ストーリーの解剖学【電子書籍】', 'ジョン・トゥルービー', 'advanced')
                ]
            },
            logic_causality: {
                label: '因果関係',
                items: [
                    rk('kobo', 'fea35a81727e3c84a1a9b55db7cc29d6', '18375334', 'rakutenkobo-ebooks/cabinet/9908/2000007509908.jpg', 'www13',
                        'ストーリーの解剖学【電子書籍】', 'ジョン・トゥルービー', 'advanced'),
                    bk(rk('book', '15728150', '19422308', 'book/cabinet/7204/9784845917204_1_3.jpg', 'www19',
                            'ストーリー ロバート・マッキーが教える物語の基本と原則', 'ロバート・マッキー（越前敏弥訳）', 'advanced'),
                       rk('kobo', 'edc0fe3ffa993fd4aec0eb12332697e5', '18286369', 'rakutenkobo-ebooks/cabinet/1508/2000007381508.jpg', 'www19',
                            'ストーリー ロバート・マッキーが教える物語の基本と原則', 'ロバート・マッキー（越前敏弥訳）', 'advanced')),
                    bk(rk('book', '17313678', '20795791', 'book/cabinet/5426/9784422215426_1_8.jpg', 'www19',
                            '物語のつむぎ方入門 〈プロット〉をおもしろくする25の方法', 'エイミー・ジョーンズ（駒田曜訳）', 'intro'),
                       rk('kobo', '01b4a58dbcf23047814f11be0ba604eb', '21855044', 'rakutenkobo-ebooks/cabinet/7223/2000012297223.jpg', 'www19',
                            '物語のつむぎ方入門 〈プロット〉をおもしろくする25の方法', 'エイミー・ジョーンズ（駒田曜訳）', 'intro'))
                ]
            },
            logic_mystery: {
                label: 'ミステリーの仕掛け',
                items: [
                    rk('book', '13396967', '17613460', 'book/cabinet/4012/9784344424012_1_3.jpg', 'www13',
                        'ミステリーの書き方（幻冬舎文庫）', '日本推理作家協会', 'intro'),
                    bk(rk('book', '17719619', '21137265', 'book/cabinet/4699/9784122074699_1_2.jpg', 'www19',
                            '推理小説作法 増補新版', '土屋隆夫'),
                       rk('kobo', '0dee5412ab3e30a8bfbe0a26f6c81ff0', '23088478', 'rakutenkobo-ebooks/cabinet/3759/2000014313759.jpg', 'www14',
                            '推理小説作法 増補新版', '土屋隆夫'))
                ]
            }
        },
        // 詩用の弱点タグ → 本の対応（タグは main.py の weakness_tags の固定語彙と一致させること）
        // 2026-12-18 の再調査（research_short_forms_deep.md）で、本命・次点の2冊構成に差し替えた。
        // 同じ本が複数タグを兼ねるのは仕様どおり
        poetry: {
            metaphor_fresh: {
                label: '比喩の鮮度',
                items: [
                    bk(rk('book', '14977189', '18605544', 'book/cabinet/8054/9784480098054_1_179.jpg', 'www14',
                            'よくわかるメタファー', '瀬戸賢一'),
                       rk('kobo', 'c36f362551e33417bcae7220542263db', '16807428', 'rakutenkobo-ebooks/cabinet/4946/2000005574946.jpg', 'www19',
                            'よくわかるメタファー', '瀬戸賢一')),
                    bk(rk('book', '535989', '10378865', 'book/cabinet/0298/9784061590298.jpg', 'www14',
                            'レトリック感覚', '佐藤信夫'),
                       rk('kobo', 'c1a26e341fad31e8a4141657a414093e', '16991721', 'rakutenkobo-ebooks/cabinet/9662/2000005849662.jpg', 'www19',
                            'レトリック感覚', '佐藤信夫')),
                    rk('book', '18494118', '21839682', 'book/cabinet/2724/9784251092724_1_3.jpg', 'www14',
                        '詩を知りたい！ 2 「比喩法」「擬人法」の詩', '白坂洋一 監修')
                ]
            },
            metaphor_symbol: {
                label: '象徴・モチーフ',
                items: [
                    rk('book', '17287918', '20773603', 'book/cabinet/2910/9784469012910_1_7.jpg', 'www14',
                        '［例解］現代レトリック事典', '瀬戸賢一・宮畑一範・小倉雅明 編著'),
                    rk('book', '18432676', '21788806', 'book/cabinet/3849/9784896943849_1_3.jpg', 'www19',
                        '図説 世界シンボル事典（軽装版）', 'ハンス・ビーダーマン')
                ]
            },
            rhythm_flow: {
                label: '行のリズム・改行',
                items: [
                    rk('book', '16833691', '20426237', 'book/cabinet/2359/9784909542359_1_65.jpg', 'www14',
                        '詩のトリセツ', '小林真大'),
                    rk('book', '18494117', '21839728', 'book/cabinet/2731/9784251092731_1_3.jpg', 'www14',
                        '詩を知りたい！ 3 「反復法」「対句法」の詩', '白坂洋一 監修')
                ]
            },
            rhythm_sound: {
                label: '音の響き',
                items: [
                    bk(rk('book', '16166403', '19879698', 'book/cabinet/9146/9784490109146.jpg', 'www14',
                            '文章を彩る 表現技法の辞典', '中村明'),
                       rk('kobo', '8b4b10a8c1b5314595812cbc26a4bc77', '25390865', 'rakutenkobo-ebooks/cabinet/7788/2000018657788.jpg', 'www14',
                            '文章を彩る 表現技法の辞典', '中村明')),
                    rk('book', '16350736', '20031976', 'book/cabinet/9191/9784490109191.jpg', 'www14',
                        '類語分類 感覚表現辞典', '中村明')
                ]
            },
            originality_viewpoint: {
                label: '視点の独自性',
                items: [
                    bk(rk('book', '16166403', '19879698', 'book/cabinet/9146/9784490109146.jpg', 'www14',
                            '文章を彩る 表現技法の辞典', '中村明'),
                       rk('kobo', '8b4b10a8c1b5314595812cbc26a4bc77', '25390865', 'rakutenkobo-ebooks/cabinet/7788/2000018657788.jpg', 'www14',
                            '文章を彩る 表現技法の辞典', '中村明')),
                    rk('book', '16833691', '20426237', 'book/cabinet/2359/9784909542359_1_65.jpg', 'www14',
                        '詩のトリセツ', '小林真大')
                ]
            },
            originality_language: {
                label: '言葉の新規性',
                items: [
                    bk(rk('book', '551373', '10390113', 'book/cabinet/0615/06159043.jpg', 'www14',
                            'レトリック認識', '佐藤信夫'),
                       rk('kobo', '140fe2974d6939c7bdf99d4f9410e5a2', '17220646', 'rakutenkobo-ebooks/cabinet/7596/2000006127596.jpg', 'www19',
                            'レトリック認識', '佐藤信夫')),
                    bk(rk('book', '1516295', '11120731', 'book/cabinet/0050/00500418.jpg', 'www14',
                            '日本語のレトリック', '瀬戸賢一'),
                       rk('kobo', 'eeb85234edc03c578ca60e50484065bd', '26518299', 'rakutenkobo-ebooks/cabinet/3658/2000020983658.jpg', 'www14',
                            '日本語のレトリック', '瀬戸賢一'))
                ]
            },
            depth_emotion: {
                label: '感情の深さ',
                items: [
                    bk(rk('book', '16264018', '19964561', 'book/cabinet/9222/9784845919222_1_13.jpg', 'www19',
                            '感情類語辞典［増補改訂版］', 'アンジェラ・アッカーマン、ベッカ・パグリッシ'),
                       rk('kobo', 'eaed0e647a7d30aaaa6d450a7f799ec7', '19258098', 'rakutenkobo-ebooks/cabinet/1883/2000008551883.jpg', 'www19',
                            '感情類語辞典［増補改訂版］', 'アンジェラ・アッカーマン、ベッカ・パグリッシ')),
                    bk(rk('book', '14999177', '18619844', 'book/cabinet/6291/9784053046291.jpg', 'www19',
                            '感情ことば選び辞典', '学研辞典編集部 編'),
                       rk('kobo', '5531086c7cc3358f8dd8b0e7db57ea93', '19624309', 'rakutenkobo-ebooks/cabinet/9137/2000009119137.jpg', 'www14',
                            '感情ことば選び辞典', '学研辞典編集部 編'))
                ]
            },
            depth_thought: {
                label: '思想・テーマ',
                items: [
                    rk('book', '1746460', '11328250', 'book/cabinet/7837/78372005.jpg', 'www19',
                        '現代詩作マニュアル ―詩の森に踏み込むために', '野村喜和夫'),
                    rk('book', '17287918', '20773603', 'book/cabinet/2910/9784469012910_1_7.jpg', 'www14',
                        '［例解］現代レトリック事典', '瀬戸賢一・宮畑一範・小倉雅明 編著')
                ]
            },
            vocabulary_choice: {
                label: '語彙の選択',
                items: [
                    bk(rk('book', '1606744', '11202616', 'book/cabinet/6768/9784053016768_1_2.jpg', 'www14',
                            'ことば選び実用辞典', '学研辞典編集部 編'),
                       rk('kobo', '188848ff8af2351bb0e2fe4e21bca638', '19624308', 'rakutenkobo-ebooks/cabinet/9135/2000009119135.jpg', 'www19',
                            'ことば選び実用辞典', '学研辞典編集部 編')),
                    bk(rk('book', '15635315', '19326579', 'book/cabinet/7021/9784053047021_1_3.jpg', 'www19',
                            '美しい日本語選び辞典', '学研辞典編集部 編'),
                       rk('kobo', '6514485cfce93062810904294beac16e', '19624307', 'rakutenkobo-ebooks/cabinet/9136/2000009119136.jpg', 'www14',
                            '美しい日本語選び辞典', '学研辞典編集部 編'))
                ]
            },
            vocabulary_margin: {
                label: '余白・行間',
                items: [
                    bk(rk('book', '16166403', '19879698', 'book/cabinet/9146/9784490109146.jpg', 'www14',
                            '文章を彩る 表現技法の辞典', '中村明'),
                       rk('kobo', '8b4b10a8c1b5314595812cbc26a4bc77', '25390865', 'rakutenkobo-ebooks/cabinet/7788/2000018657788.jpg', 'www14',
                            '文章を彩る 表現技法の辞典', '中村明')),
                    rk('book', '18494119', '21839699', 'book/cabinet/2717/9784251092717_1_3.jpg', 'www14',
                        '詩を知りたい！ 1 「倒置法」「体言止め」の詩', '白坂洋一 監修')
                ]
            }
        },
        // 短歌・俳句も、2026-12-18 の再調査（research_short_forms_deep.md）で全タグに本命・次点を登録した
        tanka: {
            structure_form: {
                label: '一首の構造',
                items: [
                    bk(rk('book', '11374621', '15584632', 'book/cabinet/4021/9784044054021_1_23.jpg', 'www19',
                            '今はじめる人のための短歌入門', '岡井隆'),
                       rk('kobo', 'ec5ac0fda98a3759bc2136c977915443', '12991770', 'rakutenkobo-ebooks/cabinet/6019/2000001556019.jpg', 'www19',
                            '今はじめる人のための短歌入門', '岡井隆')),
                    rk('book', '6866987', '14061749', 'book/cabinet/6694/9784005006694_1_3.jpg', 'www14',
                        '短歌をつくろう', '栗木京子')
                ]
            },
            structure_flow: {
                label: '連作の流れ',
                items: [
                    bk(rk('book', '18830759', '22115140', 'book/cabinet/2903/9784140162903_1_2.jpg', 'www19',
                            'NHK短歌 短歌と出会ってしまったあなたに', '松村正直'),
                       rk('kobo', '502af65dee483216b9c4d720acd52d2e', '27239271', 'rakutenkobo-ebooks/cabinet/0575/2000022520575.jpg', 'www19',
                            'NHK短歌 短歌と出会ってしまったあなたに', '松村正直')),
                    bk(rk('book', '17664460', '21091769', 'book/cabinet/5830/9784863855830_1_63.jpg', 'www19',
                            '起きられない朝のための短歌入門', '我妻俊樹・平岡直子'),
                       rk('kobo', '7e8e18e325513c0b840f717943a11878', '22978969', 'rakutenkobo-ebooks/cabinet/9703/2000014169703.jpg', 'www19',
                            '起きられない朝のための短歌入門', '我妻俊樹・平岡直子'))
                ]
            },
            imagery_scene: {
                label: '情景描写',
                items: [
                    rk('book', '894570', '10640750', 'book/cabinet/0276/9784752210276.jpg', 'www14',
                        '短歌の技法（イメージ・比喩）', '嶋岡晨'),
                    bk(rk('book', '13343862', '17551893', 'book/cabinet/3096/9784537213096.jpg', 'www14',
                            'はじめてのやさしい短歌のつくりかた', '横山未来子'),
                       rk('kobo', '8c0601354f563366a14701d93547a715', '15112277', 'rakutenkobo-ebooks/cabinet/5332/2000003825332.jpg', 'www19',
                            'はじめてのやさしい短歌のつくりかた', '横山未来子'))
                ]
            },
            imagery_emotion: {
                label: '感情の映像化',
                items: [
                    bk(rk('book', '18167496', '21551703', 'book/cabinet/0209/9784594100209_1_5.jpg', 'www19',
                            '「詠む」からはじめる ときめく短歌入門', '挿元おみそ'),
                       rk('kobo', '03f9b68956413f91a483ecde0b8566a8', '24623587', 'rakutenkobo-ebooks/cabinet/5955/2000017335955.jpg', 'www14',
                            '「詠む」からはじめる ときめく短歌入門', '挿元おみそ')),
                    rk('book', '894570', '10640750', 'book/cabinet/0276/9784752210276.jpg', 'www14',
                        '短歌の技法（イメージ・比喩）', '嶋岡晨')
                ]
            },
            rhythm_kugire: {
                label: '句切れ',
                items: [
                    bk(rk('book', '18830759', '22115140', 'book/cabinet/2903/9784140162903_1_2.jpg', 'www19',
                            'NHK短歌 短歌と出会ってしまったあなたに', '松村正直'),
                       rk('kobo', '502af65dee483216b9c4d720acd52d2e', '27239271', 'rakutenkobo-ebooks/cabinet/0575/2000022520575.jpg', 'www19',
                            'NHK短歌 短歌と出会ってしまったあなたに', '松村正直')),
                    bk(rk('book', '16383723', '20065803', 'book/cabinet/3463/9784344903463.jpg', 'www14',
                            '知識ゼロからの短歌入門', '佐佐木幸綱 監修'),
                       rk('kobo', '4c1a3f51016c3f29a6bb81dfeac7a498', '19351213', 'rakutenkobo-ebooks/cabinet/7229/2000008727229.jpg', 'www14',
                            '知識ゼロからの短歌入門', '佐佐木幸綱 監修'))
                ]
            },
            rhythm_onji: {
                label: '音数・リズム',
                items: [
                    rk('book', '16518955', '20183377', 'book/cabinet/4232/9784780424232.jpg', 'www14',
                        '基礎からわかる はじめての短歌', '高田ほのか 監修'),
                    bk(rk('book', '13343862', '17551893', 'book/cabinet/3096/9784537213096.jpg', 'www14',
                            'はじめてのやさしい短歌のつくりかた', '横山未来子'),
                       rk('kobo', '8c0601354f563366a14701d93547a715', '15112277', 'rakutenkobo-ebooks/cabinet/5332/2000003825332.jpg', 'www19',
                            'はじめてのやさしい短歌のつくりかた', '横山未来子'))
                ]
            },
            technique_hyogen: {
                label: '比喩・見立て',
                items: [
                    bk(rk('book', '13140011', '17333735', 'book/cabinet/2330/9784140162330.jpg', 'www19',
                            '作歌のヒント 新版', '永田和宏'),
                       rk('kobo', 'd683a059464838639b6e3c2a4bd405c3', '14315473', 'rakutenkobo-ebooks/cabinet/0462/2000002980462.jpg', 'www19',
                            '作歌のヒント 新版', '永田和宏')),
                    bk(rk('book', '16383723', '20065803', 'book/cabinet/3463/9784344903463.jpg', 'www14',
                            '知識ゼロからの短歌入門', '佐佐木幸綱 監修'),
                       rk('kobo', '4c1a3f51016c3f29a6bb81dfeac7a498', '19351213', 'rakutenkobo-ebooks/cabinet/7229/2000008727229.jpg', 'www14',
                            '知識ゼロからの短歌入門', '佐佐木幸綱 監修'))
                ]
            },
            technique_kotoba: {
                label: '口語と文語',
                items: [
                    bk(rk('book', '18830759', '22115140', 'book/cabinet/2903/9784140162903_1_2.jpg', 'www19',
                            'NHK短歌 短歌と出会ってしまったあなたに', '松村正直'),
                       rk('kobo', '502af65dee483216b9c4d720acd52d2e', '27239271', 'rakutenkobo-ebooks/cabinet/0575/2000022520575.jpg', 'www19',
                            'NHK短歌 短歌と出会ってしまったあなたに', '松村正直')),
                    rk('book', '16250736', '19953559', 'book/cabinet/0443/9784752210443_1_4.jpg', 'www19',
                        '短歌文法入門 改訂新版', '日本短歌総研')
                ]
            },
            resonance_yojo: {
                label: '余情',
                items: [
                    bk(rk('book', '13140011', '17333735', 'book/cabinet/2330/9784140162330.jpg', 'www19',
                            '作歌のヒント 新版', '永田和宏'),
                       rk('kobo', 'd683a059464838639b6e3c2a4bd405c3', '14315473', 'rakutenkobo-ebooks/cabinet/0462/2000002980462.jpg', 'www19',
                            '作歌のヒント 新版', '永田和宏')),
                    bk(rk('book', '18830759', '22115140', 'book/cabinet/2903/9784140162903_1_2.jpg', 'www19',
                            'NHK短歌 短歌と出会ってしまったあなたに', '松村正直'),
                       rk('kobo', '502af65dee483216b9c4d720acd52d2e', '27239271', 'rakutenkobo-ebooks/cabinet/0575/2000022520575.jpg', 'www19',
                            'NHK短歌 短歌と出会ってしまったあなたに', '松村正直'))
                ]
            },
            resonance_hibiki: {
                label: '言葉の響き',
                items: [
                    bk(rk('book', '13140011', '17333735', 'book/cabinet/2330/9784140162330.jpg', 'www19',
                            '作歌のヒント 新版', '永田和宏'),
                       rk('kobo', 'd683a059464838639b6e3c2a4bd405c3', '14315473', 'rakutenkobo-ebooks/cabinet/0462/2000002980462.jpg', 'www19',
                            '作歌のヒント 新版', '永田和宏')),
                    rk('book', '15397144', '19057912', 'book/cabinet/0429/9784752210429.jpg', 'www14',
                        '誰にも聞けない短歌の技法Q&A', '日本短歌総研')
                ]
            }
        },
        haiku: {
            vocabulary_kigo: {
                label: '季語の活かし方',
                items: [
                    bk(null,
                       rk('kobo', '90c313b742c93a02a65d479810ca5cbb', '11533858', 'rakutenkobo-ebooks/cabinet/2942/2000000062942.jpg', 'www19',
                            '一億人の季語入門', '長谷川櫂')),
                    bk(rk('book', '15799592', '19499518', 'book/cabinet/4330/9784044004330_1_3.jpg', 'www14',
                            '合本俳句歳時記 第五版', '角川書店 編'),
                       rk('kobo', 'd1e4dcfc5d323438839f79d121ac0920', '18166020', 'rakutenkobo-ebooks/cabinet/7347/2000007257347.jpg', 'www14',
                            '合本俳句歳時記 第五版', '角川書店 編'))
                ]
            },
            vocabulary_word: {
                label: '言葉選び',
                items: [
                    bk(rk('book', '18490335', '21836577', 'book/cabinet/4050/9784255014050_1_2.jpg', 'www19',
                            '夏井いつきの俳句添削事典', '夏井いつき'),
                       rk('kobo', '5b2263ede86731e2a165dd82e5c0e416', '25951903', 'rakutenkobo-ebooks/cabinet/9447/2000019639447.jpg', 'www14',
                            '夏井いつきの俳句添削事典', '夏井いつき')),
                    rk('book', '6489609', '13671622', 'book/cabinet/2849/9784046212849.jpg', 'www19',
                        'わかりやすい俳句推敲入門', '矢野景一')
                ]
            },
            kireji_effect: {
                label: '切れ字の効果',
                items: [
                    bk(rk('book', '17337036', '20814270', 'book/cabinet/7409/9784044007409_1_22.jpg', 'www19',
                            '実作俳句入門', '藤田湘子'),
                       rk('kobo', '8fc8589234d431e68f48a37aea291186', '21802888', 'rakutenkobo-ebooks/cabinet/3136/2000012223136.jpg', 'www14',
                            '実作俳句入門', '藤田湘子')),
                    bk(rk('book', '11579837', '15776035', 'book/cabinet/6014/9784046526014.jpg', 'www19',
                            '一億人の「切れ」入門', '長谷川櫂'),
                       rk('kobo', '41bd3a4f00aa34b99b356e71034cda08', '11617449', 'rakutenkobo-ebooks/cabinet/3755/2000000183755.jpg', 'www19',
                            '一億人の「切れ」入門', '長谷川櫂'))
                ]
            },
            kireji_ma: {
                label: '間・テンポ',
                items: [
                    rk('book', '14674720', '18378497', 'book/cabinet/8403/9784305708403.jpg', 'www19',
                        '俳句のルール', '井上泰至 編'),
                    rk('book', '3680208', '11546319', 'book/cabinet/9427/9784480089427.jpg', 'www14',
                        '日本語のリズム ―四拍子文化論', '別宮貞徳')
                ]
            },
            rhythm_goshichi: {
                label: '五七五のリズム',
                items: [
                    bk(rk('book', '17777081', '21183886', 'book/cabinet/7102/9784794227102.jpg', 'www14',
                            '俳句講座 季語と定型を極める', '岸本尚毅'),
                       rk('kobo', '957ff4ed5ff63d95b5163265a672ed19', '23385684', 'rakutenkobo-ebooks/cabinet/0265/2000014930265.jpg', 'www14',
                            '俳句講座 季語と定型を極める', '岸本尚毅')),
                    bk(rk('book', '17420576', '20885262', 'book/cabinet/6402/9784794226402_1_2.jpg', 'www14',
                            '音数で引く俳句歳時記・春', '西原天気 編'),
                       rk('kobo', 'b34d8184c4de3f7ea438d646d718d383', '22365791', 'rakutenkobo-ebooks/cabinet/5771/2000013085771.jpg', 'www14',
                            '音数で引く俳句歳時記・春', '西原天気 編'))
                ]
            },
            rhythm_hacho: {
                label: '破調',
                items: [
                    rk('book', '14674720', '18378497', 'book/cabinet/8403/9784305708403.jpg', 'www19',
                        '俳句のルール', '井上泰至 編'),
                    bk(rk('book', '17777081', '21183886', 'book/cabinet/7102/9784794227102.jpg', 'www14',
                            '俳句講座 季語と定型を極める', '岸本尚毅'),
                       rk('kobo', '957ff4ed5ff63d95b5163265a672ed19', '23385684', 'rakutenkobo-ebooks/cabinet/0265/2000014930265.jpg', 'www14',
                            '俳句講座 季語と定型を極める', '岸本尚毅'))
                ]
            },
            shasei_scene: {
                label: '写生',
                items: [
                    bk(rk('book', '18176021', '21559965', 'book/cabinet/0597/9784003600597_1_5.jpg', 'www14',
                            '俳諧大要', '正岡子規'),
                       rk('kobo', '74706498a1563265bca9f674bda766ba', '24943635', 'rakutenkobo-ebooks/cabinet/8513/2000017718513.jpg', 'www14',
                            '俳諧大要', '正岡子規')),
                    rk('book', '18116052', '21503404', 'book/cabinet/9510/9784309039510_1_49.jpg', 'www14',
                        '俳句読本', '高浜虚子')
                ]
            },
            shasei_satire: {
                label: '風刺・機微',
                items: [
                    rk('book', '6797627', '13995022', 'book/cabinet/1764/9784006021764_1_3.jpg', 'www14',
                        '俳句のユーモア', '坪内稔典')
                ]
            },
            yohaku_cut: {
                label: '削ぎ落とし',
                items: [
                    bk(rk('book', '6754606', '13951879', 'book/cabinet/3823/9784122053823.jpg', 'www14',
                            '省略の詩学 ―俳句のかたち', '外山滋比古'),
                       rk('kobo', '835161ad24b040e09c9ad138ef263aa5', '17354202', 'rakutenkobo-ebooks/cabinet/7424/2000000217424.jpg', 'www14',
                            '省略の詩学 ―俳句のかたち', '外山滋比古')),
                    rk('book', '14674720', '18378497', 'book/cabinet/8403/9784305708403.jpg', 'www19',
                        '俳句のルール', '井上泰至 編')
                ]
            },
            yohaku_imagination: {
                label: '想像の広がり',
                items: [
                    bk(rk('book', '17618033', '21051561', 'book/cabinet/2859/9784140162859_1_4.jpg', 'www14',
                            'NHK俳句 添削でつかむ！俳句の極意', '高柳克弘'),
                       rk('kobo', '4306daa3a3603dc08bbcd29c94debdab', '22820375', 'rakutenkobo-ebooks/cabinet/7143/2000013837143.jpg', 'www14',
                            'NHK俳句 添削でつかむ！俳句の極意', '高柳克弘')),
                    bk(rk('book', '6754606', '13951879', 'book/cabinet/3823/9784122053823.jpg', 'www14',
                            '省略の詩学 ―俳句のかたち', '外山滋比古'),
                       rk('kobo', '835161ad24b040e09c9ad138ef263aa5', '17354202', 'rakutenkobo-ebooks/cabinet/7424/2000000217424.jpg', 'www14',
                            '省略の詩学 ―俳句のかたち', '外山滋比古'))
                ]
            }
        },
        // 川柳用の弱点タグ → 本の対応（タグは main.py の weakness_tags の固定語彙と一致させること）
        senryu: {
            satire_punch: {
                label: '穿ちが弱い',
                items: [
                    rk('book', '16531385', '20190248', 'book/cabinet/0445/9784823710445.jpg', 'www19',
                        '添削から学ぶ川柳上達法', '三上博史'),
                    bk(rk('book', '17664446', '21091737', 'book/cabinet/8490/9784780428490_1_2.jpg', 'www14',
                            '川柳入門 表現のコツ50 新装改訂版', '杉山昌善 監修'),
                       rk('kobo', '32aa6236b64b3933a2881b291a8c12db', '23061310', 'rakutenkobo-ebooks/cabinet/1689/2000014281689.jpg', 'www19',
                            '川柳入門 表現のコツ50 新装改訂版', '杉山昌善 監修'))
                ]
            },
            humor_lightness: {
                label: 'おかしみ・笑いが足りない',
                items: [
                    bk(rk('book', '17664446', '21091737', 'book/cabinet/8490/9784780428490_1_2.jpg', 'www14',
                            '川柳入門 表現のコツ50 新装改訂版', '杉山昌善 監修'),
                       rk('kobo', '32aa6236b64b3933a2881b291a8c12db', '23061310', 'rakutenkobo-ebooks/cabinet/1689/2000014281689.jpg', 'www19',
                            '川柳入門 表現のコツ50 新装改訂版', '杉山昌善 監修')),
                    bk(rk('book', '17118404', '20642629', 'book/cabinet/0181/9784752240181_1_76.jpg', 'www19',
                            '魔法の文芸ー川柳を学ぶ', '江畑哲男'),
                       rk('kobo', '2dc17bc9422d32f698af42a998400840', '22242114', 'rakutenkobo-ebooks/cabinet/7546/2000012817546.jpg', 'www14',
                            '魔法の文芸ー川柳を学ぶ', '江畑哲男'))
                ]
            },
            karumi_flow: {
                label: '軽み・言い切りが弱い',
                items: [
                    bk(rk('book', '17118404', '20642629', 'book/cabinet/0181/9784752240181_1_76.jpg', 'www19',
                            '魔法の文芸ー川柳を学ぶ', '江畑哲男'),
                       rk('kobo', '2dc17bc9422d32f698af42a998400840', '22242114', 'rakutenkobo-ebooks/cabinet/7546/2000012817546.jpg', 'www14',
                            '魔法の文芸ー川柳を学ぶ', '江畑哲男')),
                    rk('book', '16531385', '20190248', 'book/cabinet/0445/9784823710445.jpg', 'www19',
                        '添削から学ぶ川柳上達法', '三上博史')
                ]
            },
            topic_current: {
                label: '時事・世相の捉え方が弱い',
                items: [
                    rk('book', '16531385', '20190248', 'book/cabinet/0445/9784823710445.jpg', 'www19',
                        '添削から学ぶ川柳上達法', '三上博史'),
                    bk(rk('book', '17664446', '21091737', 'book/cabinet/8490/9784780428490_1_2.jpg', 'www14',
                            '川柳入門 表現のコツ50 新装改訂版', '杉山昌善 監修'),
                       rk('kobo', '32aa6236b64b3933a2881b291a8c12db', '23061310', 'rakutenkobo-ebooks/cabinet/1689/2000014281689.jpg', 'www19',
                            '川柳入門 表現のコツ50 新装改訂版', '杉山昌善 監修'))
                ]
            },
            observation_everyday: {
                label: '人事・あるあるの観察が浅い',
                items: [
                    bk(rk('book', '17664446', '21091737', 'book/cabinet/8490/9784780428490_1_2.jpg', 'www14',
                            '川柳入門 表現のコツ50 新装改訂版', '杉山昌善 監修'),
                       rk('kobo', '32aa6236b64b3933a2881b291a8c12db', '23061310', 'rakutenkobo-ebooks/cabinet/1689/2000014281689.jpg', 'www19',
                            '川柳入門 表現のコツ50 新装改訂版', '杉山昌善 監修')),
                    bk(rk('book', '17733649', '21148339', 'book/cabinet/3969/9784865283969_1_2.jpg', 'www19',
                            '宇宙人のためのせんりゅう入門', '暮田真名'),
                       rk('kobo', '0d11f4e7435f393eb114510671e8b372', '23022757', 'rakutenkobo-ebooks/cabinet/5314/2000014235314.jpg', 'www14',
                            '宇宙人のためのせんりゅう入門', '暮田真名'))
                ]
            },
            wording_choice: {
                label: '言葉選び・句語の感度が弱い',
                items: [
                    bk(rk('book', '17118404', '20642629', 'book/cabinet/0181/9784752240181_1_76.jpg', 'www19',
                            '魔法の文芸ー川柳を学ぶ', '江畑哲男'),
                       rk('kobo', '2dc17bc9422d32f698af42a998400840', '22242114', 'rakutenkobo-ebooks/cabinet/7546/2000012817546.jpg', 'www14',
                            '魔法の文芸ー川柳を学ぶ', '江畑哲男')),
                    rk('book', '16531385', '20190248', 'book/cabinet/0445/9784823710445.jpg', 'www19',
                        '添削から学ぶ川柳上達法', '三上博史')
                ]
            },
            rhythm_form: {
                label: '定型・リズムが崩れている',
                items: [
                    bk(rk('book', '17118404', '20642629', 'book/cabinet/0181/9784752240181_1_76.jpg', 'www19',
                            '魔法の文芸ー川柳を学ぶ', '江畑哲男'),
                       rk('kobo', '2dc17bc9422d32f698af42a998400840', '22242114', 'rakutenkobo-ebooks/cabinet/7546/2000012817546.jpg', 'www14',
                            '魔法の文芸ー川柳を学ぶ', '江畑哲男')),
                    rk('book', '16772968', '20383216', 'book/cabinet/9795/9784309029795_1_5.jpg', 'www14',
                        'いちばんやさしい！楽しい！シルバー川柳入門（新装版）', '水野タケシ')
                ]
            },
            structure_ochi: {
                label: '構成・オチが弱い',
                items: [
                    rk('book', '16531385', '20190248', 'book/cabinet/0445/9784823710445.jpg', 'www19',
                        '添削から学ぶ川柳上達法', '三上博史'),
                    bk(rk('book', '17664446', '21091737', 'book/cabinet/8490/9784780428490_1_2.jpg', 'www14',
                            '川柳入門 表現のコツ50 新装改訂版', '杉山昌善 監修'),
                       rk('kobo', '32aa6236b64b3933a2881b291a8c12db', '23061310', 'rakutenkobo-ebooks/cabinet/1689/2000014281689.jpg', 'www19',
                            '川柳入門 表現のコツ50 新装改訂版', '杉山昌善 監修'))
                ]
            },
            cliche_expression: {
                label: '陳腐・紋切り型',
                items: [
                    bk(rk('book', '17733649', '21148339', 'book/cabinet/3969/9784865283969_1_2.jpg', 'www19',
                            '宇宙人のためのせんりゅう入門', '暮田真名'),
                       rk('kobo', '0d11f4e7435f393eb114510671e8b372', '23022757', 'rakutenkobo-ebooks/cabinet/5314/2000014235314.jpg', 'www14',
                            '宇宙人のためのせんりゅう入門', '暮田真名')),
                    rk('book', '16531385', '20190248', 'book/cabinet/0445/9784823710445.jpg', 'www19',
                        '添削から学ぶ川柳上達法', '三上博史')
                ]
            },
            over_explain: {
                label: '説明過多・言い過ぎ',
                items: [
                    rk('book', '16772968', '20383216', 'book/cabinet/9795/9784309029795_1_5.jpg', 'www14',
                        'いちばんやさしい！楽しい！シルバー川柳入門（新装版）', '水野タケシ'),
                    bk(rk('book', '17118404', '20642629', 'book/cabinet/0181/9784752240181_1_76.jpg', 'www19',
                            '魔法の文芸ー川柳を学ぶ', '江畑哲男'),
                       rk('kobo', '2dc17bc9422d32f698af42a998400840', '22242114', 'rakutenkobo-ebooks/cabinet/7546/2000012817546.jpg', 'www14',
                            '魔法の文芸ー川柳を学ぶ', '江畑哲男'))
                ]
            }
        }
    };

    // 小説用のジャンル → 本の対応（ジャンル名は main.py の genre の固定語彙と一致させること）
    // 本が未登録のジャンルは items を空にする。空のジャンルでは何も追加表示しない
    // isekai / modern_fantasy の本には flavor（味付け）を付け、AIの flavors と一致する本を優先する
    var GENRE_BOOKS = {
        novel: {
            mystery: {
                label: 'ミステリー',
                items: [
                    rk('book', '13396967', '17613460', 'book/cabinet/4012/9784344424012_1_3.jpg', 'www13',
                        'ミステリーの書き方（幻冬舎文庫）', '日本推理作家協会', 'intro'),
                    bk(rk('book', '16527473', '20188545', 'book/cabinet/8891/9784106108891.jpg', 'www14',
                            '書きたい人のためのミステリ入門', '新井久幸', 'intro'),
                       rk('kobo', '6e3e82d59d803aa4af1382a84a52299e', '19700650', 'rakutenkobo-ebooks/cabinet/2753/2000009202753.jpg', 'www19',
                            '書きたい人のためのミステリ入門', '新井久幸', 'intro')),
                    bk(rk('book', '17719619', '21137265', 'book/cabinet/4699/9784122074699_1_2.jpg', 'www19',
                            '推理小説作法 増補新版', '土屋隆夫'),
                       rk('kobo', '0dee5412ab3e30a8bfbe0a26f6c81ff0', '23088478', 'rakutenkobo-ebooks/cabinet/3759/2000014313759.jpg', 'www14',
                            '推理小説作法 増補新版', '土屋隆夫')),
                    bk(rk('book', '14003313', '17895949', 'book/cabinet/0001/9784413230001.jpg', 'www19',
                            'ミステリー小説を書くコツと裏ワザ', '若桜木虔', 'advanced'),
                       rk('kobo', 'ff1f6b9f0b2738868d07396e522c6561', '16701770', 'rakutenkobo-ebooks/cabinet/6732/2000004556732.jpg', 'www14',
                            'ミステリー小説を書くコツと裏ワザ', '若桜木虔', 'advanced')),
                    bk(rk('book', '15056132', '18675502', 'book/cabinet/1034/9784865651034.jpg', 'www14',
                            'ミステリーの書き方 17のレッスン', '柏田道夫', 'intro'),
                       rk('kobo', 'ebdd214a7ac539629fb982d0006c92c2', '20158573', 'rakutenkobo-ebooks/cabinet/9125/2000009849125.jpg', 'www14',
                            'ミステリーの書き方 17のレッスン', '柏田道夫', 'intro'))
                ]
            },
            fantasy: {
                label: 'ファンタジー',
                items: [
                    rk('book', '16715128', '20339685', 'book/cabinet/3651/9784756253651_1_3.jpg', 'www13',
                        '物語を作る人のための 世界観設定ノート', '榎本秋', 'intro'),
                    bk(rk('book', '6877975', '14084584', 'book/cabinet/8660/9784775308660.jpg', 'www19',
                            '幻想レシピ ファンタジー世界のつくり方', '榎本秋', 'intro'),
                       null),
                    bk(rk('book', '16461283', '20133397', 'book/cabinet/9784/9784299009784.jpg', 'www19',
                            'クリエイターのためのファンタジー世界構築教典', '宮永忠将'),
                       rk('kobo', '961d0665e1193265b546b308356017ab', '19500539', 'rakutenkobo-ebooks/cabinet/5375/2000008905375.jpg', 'www19',
                            'クリエイターのためのファンタジー世界構築教典', '宮永忠将')),
                    rk('book', '17792731', '21196825', 'book/cabinet/3120/9784845923120_1_5.jpg', 'www19',
                        '読者を没入させる世界観の作り方', 'ティモシー・ヒクソン', 'advanced'),
                    bk(rk('book', '17072183', '20606301', 'book/cabinet/9883/9784537219883_1_6.jpg', 'www19',
                            'ファンタジー＆異世界用語事典', '健部伸明'),
                       rk('kobo', '7474b402441d3758bc7e03e311e18d5e', '20843205', 'rakutenkobo-ebooks/cabinet/0039/2000010830039.jpg', 'www14',
                            'ファンタジー＆異世界用語事典', '健部伸明')),
                    bk(rk('book', '17865095', '21259640', 'book/cabinet/9192/9784768319192_1_5.jpg', 'www19',
                            '創作のための魔術＆錬金術用語辞典', '朝里樹'),
                       rk('kobo', '242033ac6ac73a79a882f23196298048', '23632658', 'rakutenkobo-ebooks/cabinet/3767/2000015413767.jpg', 'www19',
                            '創作のための魔術＆錬金術用語辞典', '朝里樹')),
                    rk('book', '17382921', '20853829', 'book/cabinet/3149/9784861403149_1_2.jpg', 'www19',
                        '物語づくりのための黄金パターン 世界観設定編3 中世ヨーロッパのポイント24', '榎本秋 ほか', 'intro')
                ]
            },
            isekai: {
                label: '異世界（ハイファンタジー）',
                items: [
                    rk('book', '16669003', '20304164', 'book/cabinet/0986/9784297120986.jpg', 'www14',
                        'マンガ・イラスト・ゲームを面白くする異世界設定のつくり方', '榎本秋', 'intro'),
                    rk('book', '17988154', '21371801', 'book/cabinet/1015/9784798071015_1_3.jpg', 'www19',
                        '物語やストーリーを作るための異世界"侵略"計画書', '榎本海月', 'intro', 'cheat'),
                    rk('book', '17987450', '21371131', 'book/cabinet/1022/9784798071022_1_2.jpg', 'www19',
                        '物語やストーリーを作るための異世界"開拓サバイバル"計画書', '榎本海月', 'intro', 'slowlife'),
                    rk('book', '18064168', '21452645', 'book/cabinet/1039/9784798071039_1_5.jpg', 'www14',
                        '物語やストーリーを作るための異世界"悪役令嬢"計画書', '榎本海月', 'intro', 'villainess'),
                    rk('book', '17356766', '20831748', 'book/cabinet/3064/9784861403064.jpg', 'www19',
                        '物語づくりのための黄金パターン 世界観設定編2 異世界ファンタジーのポイント75', '榎本秋 ほか', 'intro'),
                    bk(rk('book', '17072183', '20606301', 'book/cabinet/9883/9784537219883_1_6.jpg', 'www19',
                            'ファンタジー＆異世界用語事典', '健部伸明'),
                       rk('kobo', '7474b402441d3758bc7e03e311e18d5e', '20843205', 'rakutenkobo-ebooks/cabinet/0039/2000010830039.jpg', 'www14',
                            'ファンタジー＆異世界用語事典', '健部伸明'))
                ]
            },
            modern_fantasy: {
                label: '現代ファンタジー（ローファンタジー）',
                items: [
                    bk(rk('book', '17501185', '20956136', 'book/cabinet/7846/9784768317846_1_3.jpg', 'www19',
                            '創作のための呪術用語辞典', '朝里樹', null, 'occult'),
                       rk('kobo', '7d67747e278534089bd49ff5ad00f223', '22441412', 'rakutenkobo-ebooks/cabinet/5087/2000013185087.jpg', 'www14',
                            '創作のための呪術用語辞典', '朝里樹', null, 'occult')),
                    bk(rk('book', '17922542', '21313936', 'book/cabinet/2388/9784537222388_1_6.jpg', 'www14',
                            'プロの小説家が教える クリエイターのための怪異図鑑', '秀島迅・朝里樹', null, 'occult'),
                       rk('kobo', 'de3f205e892834f1b96bc471a2ecf262', '23807219', 'rakutenkobo-ebooks/cabinet/3650/2000015783650.jpg', 'www19',
                            'プロの小説家が教える クリエイターのための怪異図鑑', '秀島迅・朝里樹', null, 'occult')),
                    bk(rk('book', '17865095', '21259640', 'book/cabinet/9192/9784768319192_1_5.jpg', 'www19',
                            '創作のための魔術＆錬金術用語辞典', '朝里樹', null, 'magic'),
                       rk('kobo', '242033ac6ac73a79a882f23196298048', '23632658', 'rakutenkobo-ebooks/cabinet/3767/2000015413767.jpg', 'www19',
                            '創作のための魔術＆錬金術用語辞典', '朝里樹', null, 'magic')),
                    rk('book', '12255776', '16371316', 'book/cabinet/1764/9784862551764.jpg', 'www14',
                        '中二病超図鑑', 'レッカ社', 'intro', 'psychic')
                ]
            },
            sf: {
                label: 'SF',
                items: [
                    bk(rk('book', '14782983', '18457741', 'book/cabinet/6845/9784152096845.jpg', 'www19',
                            'SFの書き方 「ゲンロン大森望SF創作講座」全記録', '大森望編', 'advanced'),
                       rk('kobo', '187c4befee5337dc9650143d9ad90cd8', '16540633', 'rakutenkobo-ebooks/cabinet/4778/2000005284778.jpg', 'www14',
                            'SFの書き方 「ゲンロン大森望SF創作講座」全記録', '大森望編', 'advanced'))
                ]
            },
            romance: {
                label: '恋愛',
                items: []
            },
            love_comedy: {
                label: 'ラブコメ',
                items: []
            },
            historical: {
                label: '歴史',
                items: [
                    bk(rk('book', '6405034', '13594053', 'book/cabinet/5265/9784844135265.jpg', 'www19',
                            '時代小説を書く', '若桜木虔ほか'),
                       null),
                    bk(rk('book', '17098235', '20626201', 'book/cabinet/3571/9784166613571_1_6.jpg', 'www14',
                            '人生を豊かにする 歴史・時代小説教室', '安部龍太郎・門井慶喜・畠中恵', 'intro'),
                       rk('kobo', 'a719bb5a9ea834fcbd0ccded34df2480', '21081153', 'rakutenkobo-ebooks/cabinet/0113/2000011050113.jpg', 'www19',
                            '人生を豊かにする 歴史・時代小説教室', '安部龍太郎・門井慶喜・畠中恵', 'intro')),
                    bk(rk('book', '12546432', '16696061', 'book/cabinet/8942/9784167838942_1_3.jpg', 'www14',
                            '考証要集', '大森洋平'),
                       rk('kobo', '457fd80467653d28b3d16c2c0d88742c', '17171837', 'rakutenkobo-ebooks/cabinet/9586/2000006049586.jpg', 'www19',
                            '考証要集', '大森洋平')),
                    bk(rk('book', '18394822', '21759059', 'book/cabinet/7157/9784122077157_1_3.jpg', 'www19',
                            '文章作法 小説の書き方', '伊藤桂一'),
                       rk('kobo', 'c02b3f9a74f1318b9fb9690c66058d34', '25647215', 'rakutenkobo-ebooks/cabinet/6721/2000019216721.jpg', 'www19',
                            '文章作法 小説の書き方', '伊藤桂一'))
                ]
            },
            horror: {
                label: 'ホラー',
                items: [
                    bk(rk('book', '12704254', '16865466', 'book/cabinet/4898/9784309274898.jpg', 'www14',
                            '恐怖の作法 ホラー映画の技術', '小中千昭', 'advanced'),
                       rk('kobo', 'db1913186a4c34abb167ed981251c3a0', '16383252', 'rakutenkobo-ebooks/cabinet/2776/2000005102776.jpg', 'www14',
                            '恐怖の作法 ホラー映画の技術', '小中千昭', 'advanced')),
                    bk(rk('book', '16634681', '20277951', 'book/cabinet/9120/9784041109120_1_3.jpg', 'www14',
                            '一生忘れない怖い話の語り方', '吉田悠軌', 'intro'),
                       rk('kobo', 'cee4ab163bc73dcd86963c2f828ac09b', '19921710', 'rakutenkobo-ebooks/cabinet/8486/2000009478486.jpg', 'www14',
                            '一生忘れない怖い話の語り方', '吉田悠軌', 'intro')),
                    bk(rk('book', '17946726', '21334707', 'book/cabinet/3190/9784327453190_1_5.jpg', 'www19',
                            '英日バイリンガル現代ゴシック小説の書き方', 'ブライアン・エヴンソン'),
                       rk('kobo', '36499d3f3ac23506a61e0437d8d91139', '24048755', 'rakutenkobo-ebooks/cabinet/0927/2000016250927.jpg', 'www14',
                            '英日バイリンガル現代ゴシック小説の書き方', 'ブライアン・エヴンソン'))
                ]
            },
            youth: {
                label: '青春・学園',
                items: []
            },
            comedy: {
                label: 'コメディ',
                items: [
                    rk('book', '11432523', '15634511', 'book/cabinet/2970/9784875862970.jpg', 'www14',
                        'だれでも書けるコメディシナリオ教室', '丸山智子', 'intro'),
                    bk(rk('book', '3705202', '11559356', 'book/cabinet/3233/9784087203233_1_2.jpg', 'www19',
                            '必笑小咄のテクニック', '米原万里', 'intro'),
                       rk('kobo', '0b63510215243e67825322e4366f45a0', '16765542', 'rakutenkobo-ebooks/cabinet/9846/2000002699846.jpg', 'www14',
                            '必笑小咄のテクニック', '米原万里', 'intro'))
                ]
            },
            contemporary: {
                label: '現代もの',
                items: [
                    bk(rk('book', '18314434', '21680300', 'book/cabinet/5439/9784101255439_1_10.jpg', 'www14',
                            '小説作法の奥義', '阿刀田高'),
                       rk('kobo', 'd8c838669a45373aa2c49cdc036e65c5', '25217603', 'rakutenkobo-ebooks/cabinet/7816/2000018257816.jpg', 'www14',
                            '小説作法の奥義', '阿刀田高')),
                    bk(rk('book', '6016708', '13159517', 'book/cabinet/6316/9784106036316.jpg', 'www19',
                            '小説作法ABC', '島田雅彦'),
                       rk('kobo', 'ca8ab191d323357e913c5c65404b4eb7', '21180438', 'rakutenkobo-ebooks/cabinet/7528/2000011177528.jpg', 'www19',
                            '小説作法ABC', '島田雅彦')),
                    rk('book', '12877459', '17054051', 'book/cabinet/6357/9784480096357.jpg', 'www19',
                        '現代小説作法', '大岡昇平')
                ]
            },
            other: {
                label: 'その他',
                items: [
                    bk(rk('book', '15111945', '18757837', 'book/cabinet/1818/9784040821818_1_14.jpg', 'www14',
                            'エンタテインメントの作り方', '貴志祐介', 'intro'),
                       rk('kobo', 'b0de3ceaf71131b8b6836bb226e78cd0', '16808197', 'rakutenkobo-ebooks/cabinet/5772/2000005575772.jpg', 'www19',
                            'エンタテインメントの作り方', '貴志祐介', 'intro')),
                    bk(rk('book', '18779292', '22075686', 'book/cabinet/5209/9784845925209_1_55.jpg', 'www19',
                            '小説家のための編集教室', 'レニ・ブラウン、デイヴ・キング', 'advanced'),
                       rk('kobo', '9e173fffd5323a0faeb58a10b4b9a762', '26923890', 'rakutenkobo-ebooks/cabinet/5102/2000021815102.jpg', 'www19',
                            '小説家のための編集教室', 'レニ・ブラウン、デイヴ・キング', 'advanced'))
                ]
            }
        }
    };
    // 短詩形の形式（フォーム）→ 本の対応。extra.form に対応するプールがある時だけ、
    // タグ本とは別に1冊追加する（形式名つきのキャプションで出す）。
    // 専用書の無い形式（詩の散文詩・定型詩、俳句の無季、短歌の口語など）は登録しない
    var FORM_BOOKS = {
        poetry: {
            free: {
                label: '自由詩',
                items: [
                    rk('book', '1746460', '11328250', 'book/cabinet/7837/78372005.jpg', 'www19',
                        '現代詩作マニュアル ―詩の森に踏み込むために', '野村喜和夫')
                ]
            }
        },
        haiku: {
            jiyuritsu: {
                label: '自由律',
                items: [
                    rk('book', '14674720', '18378497', 'book/cabinet/8403/9784305708403.jpg', 'www19',
                        '俳句のルール', '井上泰至 編')
                ]
            },
            hacho: {
                label: '破調',
                items: [
                    rk('book', '14674720', '18378497', 'book/cabinet/8403/9784305708403.jpg', 'www19',
                        '俳句のルール', '井上泰至 編')
                ]
            }
        },
        tanka: {
            bungo: {
                label: '文語短歌',
                items: [
                    rk('book', '16250736', '19953559', 'book/cabinet/0443/9784752210443_1_4.jpg', 'www19',
                        '短歌文法入門 改訂新版', '日本短歌総研')
                ]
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

    // 候補1件（単体の本・bkペア・セット配列）の level を返す。付けていない本は null（中間）
    function pickLevel(pick) {
        if (!pick) { return null; }
        if (Array.isArray(pick)) {
            // セットは、構成する本の level が揃っている時だけ、その level とみなす
            var lv = null;
            for (var i = 0; i < pick.length; i++) {
                var l = pickLevel(pick[i]);
                if (l) {
                    if (lv && lv !== l) { return null; }
                    lv = l;
                }
            }
            return lv;
        }
        if (isPair(pick)) {
            return (pick.paper && pick.paper.level) || (pick.ebook && pick.ebook.level) || null;
        }
        return pick.level || null;
    }

    // 候補1件（単体の本・bkペア・セット配列）の flavor を返す。付けていない本は null
    function pickFlavor(pick) {
        if (!pick) { return null; }
        if (Array.isArray(pick)) {
            // セットは、構成する本の flavor が揃っている時だけ、その flavor とみなす
            var fv = null;
            for (var i = 0; i < pick.length; i++) {
                var f = pickFlavor(pick[i]);
                if (f) {
                    if (fv && fv !== f) { return null; }
                    fv = f;
                }
            }
            return fv;
        }
        if (isPair(pick)) {
            return (pick.paper && pick.paper.flavor) || (pick.ebook && pick.ebook.flavor) || null;
        }
        return pick.flavor || null;
    }

    // ジャンル本の候補を、作品の flavors（味付け）で段組みして最も上の段を返す。
    // 第1段=flavor が作品の flavors のいずれかと一致する本、第2段=flavor なしの本（総合本）、
    // 第3段=その他の本。flavors が無い・空の場合は全体をそのまま返す
    function flavorTierPool(items, flavors) {
        var pool = (items || []).slice();
        if (!flavors || !flavors.length) { return pool; }
        var tiers = [
            pool.filter(function (p) { var f = pickFlavor(p); return !!f && flavors.indexOf(f) >= 0; }),
            pool.filter(function (p) { return !pickFlavor(p); }),
            pool.filter(function (p) { var f = pickFlavor(p); return !!f && flavors.indexOf(f) < 0; })
        ];
        for (var t = 0; t < tiers.length; t++) {
            if (tiers[t].length) { return tiers[t]; }
        }
        return [];
    }

    // 項目スコア（10点満点）から希望レベルを決める。3以下→入門、4〜6→応用、
    // 7以上とスコア不明の時は希望なし（null）
    function desiredLevel(score) {
        var s = Number(score);
        if (isNaN(s)) { return null; }
        if (s <= 3) { return 'intro'; }
        if (s <= 6) { return 'advanced'; }
        return null;
    }

    // items から1つ（セットはセットのまま）ランダムに選ぶ。ミステリー本は許可時のみ候補に入れる。
    // score が渡され、希望レベルが決まる場合は、希望に合う本→中間の本→反対レベルの本の
    // 順で候補を絞る（上の段が空なら次の段から選ぶので、本は必ず1冊は出る）
    function pickFromItems(items, extra, tags, score) {
        var pool = (items || []).filter(function (pick) {
            return !isMysteryPick(pick) || mysteryAllowed(extra, tags);
        });
        if (!pool.length) { return null; }
        var want = desiredLevel(score);
        if (want) {
            var tiers = [
                pool.filter(function (p) { return pickLevel(p) === want; }),
                pool.filter(function (p) { return !pickLevel(p); }),
                pool.filter(function (p) { var l = pickLevel(p); return !!l && l !== want; })
            ];
            for (var t = 0; t < tiers.length; t++) {
                if (tiers[t].length) { pool = tiers[t]; break; }
            }
        }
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
    // scores が渡された場合、レベル分けはタグの親項目（タグ名の _ より前）のスコアで判断する
    function tagPick(tag, extra, tags, kind, scores) {
        kind = kind || 'novel';
        var parentScore = scores ? scores[tag.split('_')[0]] : undefined;
        var group = (TAGS[kind] || {})[tag];
        if (hasBooks(group)) {
            var books = pickFromItems(group.items, extra, tags, parentScore);
            if (books) { return { tag: tag, label: group.label, books: books }; }
        }
        var parentGroup = (BOOKS[kind] || {})[tag.split('_')[0]];
        if (hasBooks(parentGroup)) {
            var fallback = pickFromItems(parentGroup.items, extra, tags, parentScore);
            if (fallback) { return { tag: tag, label: parentGroup.label, books: fallback }; }
        }
        return null;
    }

    // ジャンル本の追加分 { label, caption, books } を返す（小説のみ）。
    // ジャンルに対応する本が無い場合と、選ばれた本が既に表示中（タイトル一致）の場合は null。
    // extra.flavors がある場合は、味付けの段組み（一致→総合本→その他）で候補を絞る
    function genrePick(extra, picks) {
        var group = (GENRE_BOOKS.novel || {})[extra && extra.genre];
        if (!hasBooks(group)) { return null; }
        var pool = group.items.filter(function (pick) {
            return !isMysteryPick(pick) || mysteryAllowed(extra, []);
        });
        pool = flavorTierPool(pool, extra && extra.flavors);
        if (!pool.length) { return null; }
        var pick = pool[Math.floor(Math.random() * pool.length)];
        var books = Array.isArray(pick) ? pick : [pick];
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

    // 弱点タグが無い作品向けのジャンル本 { label, caption, books } を返す（小説のみ）。
    // ジャンル本のプールから、上級（advanced）の本だけを候補にして1冊出す。
    // flavor の段組みが使える場合は、flavor 一致→総合本→その他の順（外側）に、
    // その内側で advanced→中間→intro の順に絞る。ジャンルに本が無い場合は null
    function genreAdvancedPick(extra) {
        var group = (GENRE_BOOKS.novel || {})[extra && extra.genre];
        if (!hasBooks(group)) { return null; }
        var pool = group.items.filter(function (pick) {
            return !isMysteryPick(pick) || mysteryAllowed(extra, []);
        });
        if (!pool.length) { return null; }
        var flavors = (extra && extra.flavors) || [];
        var flavorPools;
        if (flavors.length) {
            flavorPools = [
                pool.filter(function (p) { var f = pickFlavor(p); return !!f && flavors.indexOf(f) >= 0; }),
                pool.filter(function (p) { return !pickFlavor(p); }),
                pool.filter(function (p) { var f = pickFlavor(p); return !!f && flavors.indexOf(f) < 0; })
            ];
        } else {
            flavorPools = [pool];
        }
        var levels = ['advanced', null, 'intro'];
        for (var fp = 0; fp < flavorPools.length; fp++) {
            if (!flavorPools[fp].length) { continue; }
            for (var li = 0; li < levels.length; li++) {
                var cand = flavorPools[fp].filter(function (p) { return pickLevel(p) === levels[li]; });
                if (cand.length) {
                    var pick = cand[Math.floor(Math.random() * cand.length)];
                    var books = Array.isArray(pick) ? pick : [pick];
                    return { label: group.label, caption: '『' + group.label + '』を書くなら', books: books };
                }
            }
        }
        return null;
    }

    // 形式本の追加分 { label, caption, books } を返す（短詩形のみ）。
    // extra.form に対応するプールが無い場合と、選ばれた本が既に表示中（タイトル一致）の場合は null
    function formPick(kind, extra, picks) {
        var group = (FORM_BOOKS[kind] || {})[extra && extra.form];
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
        return { label: group.label, caption: group.label + 'を書くなら', books: books };
    }

    // 川柳の常備枠 { label, caption, books } を返す。BOOKS.senryu.general（はじめての五七五）を、
    // 既に表示中の本と重ならない時だけ1冊追加する
    function senryuBasePick(picks) {
        var group = (BOOKS.senryu || {}).general;
        if (!hasBooks(group)) { return null; }
        var books = pickFromItems(group.items, {}, []);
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
        return { label: group.label, caption: '川柳を書くなら', books: books };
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
        // 表紙画像は楽天CDNのCORS制限で保存画像に写せないため、画像保存からは除外する
        // （タイトル・著者などのテキストだけが写る）
        if (img.setAttribute) { img.setAttribute('data-html2canvas-ignore', 'true'); }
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
    // extra = { weaknessTags, genre, flavors, form } は任意（genre / flavors は小説のみ、
    // form は短詩形のみ。短歌は style の値を form として渡す）。
    // 有効な weaknessTags があればタグから1冊ずつ選ぶ。小説はマッチしたタグすべて
    // （冊数の上限なし）、短詩形は従来通り先頭2タグまで。
    // 小説で weaknessTags が空（有効なタグが無い）場合は「弱点なし」として、タグ方式・
    // スコア方式のどちらにも行かず、そのジャンルの上級本だけを1冊出す。
    // weaknessTags 自体が渡されていない場合は従来方式
    // （点数の低い2項目・同点は全部から1冊ずつランダム）。
    // どちらの方式でも「ミステリーの書き方」は genre が mystery の時か
    // logic_mystery タグがある時だけ候補に入れる。
    // 小説では、genre に対応するジャンル本（GENRE_BOOKS）があれば、通常の表示に
    // 1冊追加する。既に表示中の本は追加しない。
    // bk() のペアが表示対象に含まれる場合だけ、紙書籍／電子書籍の切り替えボタンを出す。
    // 切り替えでは、表示中の本はそのままに、リンク・画像・ピクセルだけを形式に合わせて
    // 差し替える（選び直しは、新しい解析結果を表示する通常の render の時だけ行う）。
    // 短歌・俳句は、本が登録されたグループ・タグについてだけ表示される。
    // 「紙書籍／電子書籍」の切り替えボタンを作る。押すと選択を保存して再描画する
    function formatToggle() {
        var box = el('div', 'margin:0 0 10px;');
        // 切り替えボタンはUI部品なので、保存画像には写さない
        if (box.setAttribute) { box.setAttribute('data-html2canvas-ignore', 'true'); }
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

        var noWeakness = false;
        if (reuse) {
            // 本の選択・ジャンル本の追加・重複回避などの判定結果は前回と同一になる
            picks = lastRender.picks;
            byTags = lastRender.byTags;
            noWeakness = !!lastRender.noWeakness;
        } else {
            var tags = validTags(extra, kind);
            // 小説で、weaknessTags が渡されたのに有効なタグが1つも無い場合は「弱点なし」として、
            // タグ方式・スコア方式のどちらにも行かず、そのジャンルの上級本だけを出す
            noWeakness = kind === 'novel' && Array.isArray(extra.weaknessTags) && !tags.length;
            if (noWeakness) {
                var adv = genreAdvancedPick(extra);
                if (adv) { picks.push(adv); }
            } else {
                if (tags.length) {
                    byTags = true;
                    // 冊数上限の撤廃は小説のみ（短詩形は次工程の担当のため従来通り先頭2タグまで）
                    var useTags = kind === 'novel' ? tags : tags.slice(0, 2);
                    useTags.forEach(function (tag) {
                        var p = tagPick(tag, extra, tags, kind, scores);
                        if (p) { picks.push(p); }
                    });
                }
                if (!picks.length) {
                    byTags = false;
                    weakest(kind, scores, 2).forEach(function (key) {
                        var group = BOOKS[kind][key];
                        var books = pickFromItems(group.items, extra, tags, scores ? scores[key] : undefined);
                        if (books) { picks.push({ label: group.label, books: books }); }
                    });
                }
                if (kind === 'novel') {
                    var g = genrePick(extra, picks);
                    if (g) { picks.push(g); }
                }
                if (kind === 'poetry' || kind === 'haiku' || kind === 'tanka') {
                    var f = formPick(kind, extra, picks);
                    if (f) { picks.push(f); }
                }
                if (kind === 'senryu') {
                    var sb = senryuBasePick(picks);
                    if (sb) { picks.push(sb); }
                }
            }
        }
        lastRender = { container: container, kind: kind, scores: scores, extra: extra, picks: picks, byTags: byTags, noWeakness: noWeakness };
        if (!picks.length) { container.style.display = 'none'; return; }   // 本がなければ、枠ごと出さない

        // 結果と区別できるよう、枠で囲む
        var wrap = el('div', 'max-width:520px;margin:0 auto;padding:16px;text-align:left;' +
            'border:1px solid rgba(128,128,128,0.35);border-radius:10px;background:rgba(128,128,128,0.06);');
        wrap.appendChild(el('div', 'font-size:11px;letter-spacing:0.15em;color:#999;margin:0 0 4px;', 'PR'));
        wrap.appendChild(el('h3', 'margin:0 0 4px;font-size:16px;', '学ぶならこれ！'));
        wrap.appendChild(el('p', 'margin:0 0 10px;font-size:12px;color:#777;',
            byTags
                ? '今回の分析で見えた弱点に合わせた、おすすめの本です。'
                : (noWeakness
                    ? 'この作品のジャンルに合わせた、おすすめの本です。'
                    : '今回、点数が低かった項目に合わせた、おすすめの本です。')));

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

    window.BookRecommend = { render: render, clear: clear, weakest: weakest, BOOKS: BOOKS, TAGS: TAGS, GENRE_BOOKS: GENRE_BOOKS, FORM_BOOKS: FORM_BOOKS, genrePick: genrePick, genreAdvancedPick: genreAdvancedPick, formPick: formPick, senryuBasePick: senryuBasePick, pickFlavor: pickFlavor, tagPick: tagPick, validTags: validTags, bk: bk, rk: rk, setFormat: setFormat, getFormat: function () { return currentFormat; } };
})();
