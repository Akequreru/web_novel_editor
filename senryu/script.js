// 点数は、整数のときも「3.0」のように、小数第1位まで表示する
function formatScore(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n.toFixed(1) : v;
}

let myChart = null;

// 画像拡大・モーダル制御
document.addEventListener('DOMContentLoaded', () => {
    const modal = document.getElementById('image-modal');
    const fullImg = document.getElementById('full-img');
    const closeBtn = document.querySelector('.close-modal');
    const modalOverlay = document.querySelector('.modal-overlay');

    if (!modal || !fullImg) return;

    const closeModal = () => { modal.classList.add('hidden'); };

    document.querySelectorAll('.zoomable').forEach(img => {
        img.addEventListener('click', function () {
            modal.classList.remove('hidden');
            fullImg.src = this.src;
        });
    });

    if (closeBtn) closeBtn.addEventListener('click', closeModal);
    if (modalOverlay) modalOverlay.addEventListener('click', closeModal);
    window.addEventListener('keydown', (e) => { if (e.key === "Escape") closeModal(); });
});

// 解析結果の描画
function renderResult(data) {
    const resultDiv = document.getElementById('result');

    const avgScore = data.average_score;
    document.getElementById('avg-score').innerText = formatScore(avgScore);
    const mainStar = document.getElementById('main-star-rating');
    mainStar.style.setProperty('--rating-width', `${(avgScore / 5) * 100}%`);

    document.getElementById('overall-summary').innerText = data.overall_summary;

    // --- 1. 川柳専用レーダーチャート ---
    const ctx = document.getElementById('scoreChart').getContext('2d');
    if (myChart) { myChart.destroy(); }

    myChart = new Chart(ctx, {
        type: 'radar',
        data: {
            labels: ['穿ち', 'おかしみ', '軽み', '観察', '言葉と定型'],
            datasets: [{
                data: [
                    data.analysis_scores.satire,
                    data.analysis_scores.humor,
                    data.analysis_scores.karumi,
                    data.analysis_scores.observation,
                    data.analysis_scores.technique
                ],
                fill: true,
                // 以下省略
                backgroundColor: 'rgba(232, 100, 60, 0.2)', // 川柳らしく軽快な山吹・ゴールド系に
                borderColor: 'rgb(232, 100, 60)',
                pointBackgroundColor: 'rgb(232, 100, 60)',
                borderWidth: 3
            }]
        },
        options: {
            scales: {
                r: {
                    ticks: { display: false, stepSize: 1 },
                    pointLabels: { font: { family: "'Shippori Mincho', 'Noto Serif JP', 'Hiragino Mincho ProN', 'Yu Mincho', serif", size: 16, weight: '600' }, color: '#26231f' },
                    suggestedMin: 0,
                    suggestedMax: 10
                }
            },
            plugins: { legend: { display: false } }
        }
    });

    // 字体の読み込みが間に合わなかった場合に備え、読み込み後にグラフを描き直す
    if (document.fonts && document.fonts.load) {
        document.fonts.load("600 16px 'Shippori Mincho'").then(function () { if (myChart) { myChart.update(); } });
    }

    // 良い点・悪い点リストの生成
    const goodList = document.getElementById('good-list');
    const badList = document.getElementById('bad-list');
    goodList.innerHTML = ''; badList.innerHTML = '';

    data.editor.good.filter(item => item !== "").forEach(item => {
        const li = document.createElement('li'); li.innerText = item; goodList.appendChild(li);
    });
    data.editor.bad.filter(item => item !== "").forEach(item => {
        const li = document.createElement('li'); li.innerText = item; badList.appendChild(li);
    });

    // 4人のAI俳人レビュー生成
    const cardsContainer = document.getElementById('reader-cards');
    cardsContainer.innerHTML = '';

    data.readers.forEach(r => {
        let icon = "👤";
        if (r.name === "カイト") icon = "🎧";
        if (r.name === "ミユ") icon = "✨";
        if (r.name === "サトウ") icon = "👤";
        if (r.name === "ハルカ") icon = "📚";

        const card = document.createElement('div');
        card.className = 'card';
        card.innerHTML = `
            <div class="reader-icon">${icon}</div>
            <div class="reader-content">
                <div class="reader-header">
                    <span class="reader-name">${r.name}</span>
                    <span class="reader-meta">${r.gender} / ${r.age}</span>
                </div>
                <div class="reader-rating-row">
                    <div class="star-rating" style="--rating-width: ${(r.score / 5) * 100}%">☆☆☆☆☆</div>
                    <span class="reader-score">${formatScore(r.score)}</span>
                </div>
                <p class="reader-comment">${r.comment}</p>
            </div>
        `;
        cardsContainer.innerHTML += card.outerHTML;
    });

    // 弱点タグ（あればタグ優先、無ければ点数の低い項目）に合わせた本と、常備枠の本を保存ボタンの上に表示。本が未登録の間は、何も出ない
    if (window.BookRecommend) { BookRecommend.render(document.getElementById('book-recs'), 'senryu', data.analysis_scores, { weaknessTags: data.weakness_tags }); }

    resultDiv.classList.remove('hidden');
}

// 詠むボタンのクリックイベント
document.getElementById('analyze-btn').addEventListener('click', async () => {
    const DEBUG_MODE = false; // 💡 実際のAPIでテストするためfalseにします
    const text = document.getElementById('novel-text').value;
    const fileInput = document.getElementById('novel-file');
    const loading = document.getElementById('loading');
    const resultDiv = document.getElementById('result');
    const exampleTextSection = document.getElementById('example-use-text-section');

    if (!text && (!fileInput.files || fileInput.files.length === 0)) {
        alert("川柳を入力するか、テキストファイルをアップロードしてください");
        return;
    }

    loading.classList.remove('hidden');
    resultDiv.classList.add('hidden');
    if (window.BookRecommend) { BookRecommend.clear(document.getElementById('book-recs')); }
    if (exampleTextSection) exampleTextSection.classList.add('hidden');

    if (DEBUG_MODE) {
        // デバッグ用ダミー
        const dummySenryuData = {
            "analysis_scores": { "satire": 8, "humor": 9, "karumi": 7, "observation": 8, "technique": 8 },
            "editor": {
                "good": ["身近な題材を穿つ視点が鋭い。", "下五の言い切りが軽妙でキレがある。"],
                "bad": ["特にありません。よくできた川柳です。"]
            },
            "readers": [
                {"name": "カイト", "age": "学生", "gender": "男", "score": 4.5, "comment": "あるあるすぎて笑った！"},
                {"name": "ミユ", "age": "学生", "gender": "女", "score": 4.0, "comment": "ちょっと切ない感じが共感できます。"},
                {"name": "サトウ", "age": "社会人", "gender": "男", "score": 4.8, "comment": "穿ちが効いている。極めて知的。"},
                {"name": "ハルカ", "age": "社会人", "gender": "女", "score": 5.0, "comment": "言い切りの軽みが見事。これぞ川柳の美学です。"}
            ],
            "average_score": 4.6,
            "overall_summary": "よくできた川柳です。"
        };
        setTimeout(() => {
            loading.classList.add('hidden');
            renderResult(dummySenryuData);
        }, 1000);
        return;
    }

    // --- 本番モード（API通信） ---
    const selectedMode = document.querySelector('input[name="analyze-mode"]:checked').value;
    const formData = new FormData();
    
    if (fileInput.files && fileInput.files.length > 0) {
        formData.append('file', fileInput.files[0]);
    } else {
        formData.append('text', text);
    }
    formData.append('mode', selectedMode);

    try {
        // 💡 Live ServerからFastAPI（8000ポート）へ明示的に送信
        const response = await fetch("/api/shitayomi/senryu", { method: "POST", body: formData });
        const data = await response.json();
        if (data.error) throw new Error(data.error);
        renderResult(data);
    } catch (err) {
        alert("エラーが発生しました: " + err.message);
    } finally {
        loading.classList.add('hidden');
    }
});

// ファイルが選択されたらテキストエリアに案内を出す処理
document.getElementById('novel-file').addEventListener('change', function(e) {
    const file = e.target.files[0];
    if (file) {
        document.getElementById('novel-text').value = `【ファイル読み込み完了】\nファイル名: ${file.name}\n「詠んでもらう」ボタンを押すと解析が始まります。`;
    }
});

// 🖼️ 結果画面をJPG画像としてダウンロードする機能
document.getElementById('save-image-btn').addEventListener('click', () => {
    const target = document.getElementById('result'); 
    if (!target) { alert("保存する結果が見つかりません。"); return; }

    html2canvas(target, {
        backgroundColor: '#ffffff',
        useCORS: true,
        scale: 2
    }).then(canvas => {
        const imageData = canvas.toDataURL('image/jpeg', 0.9);
        const downloadLink = document.createElement('a');
        downloadLink.href = imageData;
        downloadLink.download = `川柳解析結果_${new Date().toLocaleDateString()}.jpg`;
        document.body.appendChild(downloadLink);
        downloadLink.click();
        document.body.removeChild(downloadLink);
    }).catch(error => {
        console.error("画像保存エラー:", error);
        alert("画像の保存に失敗しました。");
    });
});