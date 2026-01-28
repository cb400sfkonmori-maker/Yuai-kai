
// Constants and State
const elements = {
    inputs: {
        currentRevenue: document.getElementById('currentRevenue'),
        currentLabor: document.getElementById('currentLabor'),
        currentAdmin: document.getElementById('currentAdmin'),
        targetRevenue: document.getElementById('targetRevenue'),
        targetLaborRatio: document.getElementById('targetLaborRatio'),
        strategicFee: document.getElementById('strategicFee'),
    },
    displays: {
        laborGap: document.getElementById('laborGapDisplay'),
        bonusPool: document.getElementById('bonusPoolDisplay'),
        bpoBudget: document.getElementById('bpoBudgetDisplay'),
        tableBody: document.getElementById('comparisonTableBody'),
        chartCanvas: document.getElementById('costChart'),
        analysisText: document.getElementById('yieldAnalysisText'),
        currentRatio: document.getElementById('currentRatioDisplay'),
    }
};

let chartInstance = null;

// Helper: Formatters
const parseVal = (str) => {
    if (!str) return 0;
    // Remove commas and parse
    return Number(String(str).replace(/,/g, ''));
};

const formatNumber = (num) => {
    if (isNaN(num)) return '';
    return num.toLocaleString('ja-JP');
};

const formatMoney = (amount) => {
    return new Intl.NumberFormat('ja-JP', { style: 'currency', currency: 'JPY' }).format(amount);
};

const formatDiff = (amount) => {
    const sign = amount > 0 ? '+' : '';
    return sign + formatMoney(amount);
};

// Input Handlers for Commas
const setupInputFormatting = () => {
    Object.values(elements.inputs).forEach(input => {
        // Initial format
        if (input.type === 'text') {
            const initialVal = parseVal(input.value);
            input.value = formatNumber(initialVal);
        }

        // Focus: Remove commas
        input.addEventListener('focus', (e) => {
            if (e.target.type === 'text') {
                const val = parseVal(e.target.value);
                e.target.value = val === 0 ? '' : val;
                e.target.select();
            }
        });

        // Blur: Add commas
        input.addEventListener('blur', (e) => {
            if (e.target.type === 'text') {
                const val = parseVal(e.target.value);
                e.target.value = formatNumber(val);
                calculate(); // Recalculate on blur
            } else {
                calculate();
            }
        });

        // Enter key support
        input.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') input.blur();
        });
    });
};

// Main Simulation Logic
const calculate = () => {
    // Get values (Parse commas)
    const currentRev = parseVal(elements.inputs.currentRevenue.value);
    const currentLabor = parseVal(elements.inputs.currentLabor.value);
    const currentAdmin = parseVal(elements.inputs.currentAdmin.value);

    const targetRev = parseVal(elements.inputs.targetRevenue.value);
    const stratFee = parseVal(elements.inputs.strategicFee.value);

    // 0. Update Current Ratio Display
    let currentRatioVal = 0;
    if (currentRev > 0) {
        currentRatioVal = (currentLabor / currentRev) * 100;
    }
    elements.displays.currentRatio.textContent = `(${currentRatioVal.toFixed(1)}%)`;
    elements.displays.currentRatio.style.color = currentRatioVal > 70 ? '#f87171' : '#34d399';

    // ============================================
    // FIXED COST MODEL IMPLEMENTATION
    // Logic: Target Costs = Current Costs (Fixed)
    // ============================================
    const targetLaborFixed = currentLabor;
    const targetAdminFixed = currentAdmin;

    // Ideal Labor Gap (Reference Only)
    // Gap = Ideal (Benchmark) - Current
    // If Benchmark (68.7%) implies lower cost, the gap is negative (Cost Reduction needed).
    // If Benchmark implies higher cost, the gap is positive (Allowable Increase).
    const targetRatioIdx = Number(elements.inputs.targetLaborRatio.value) / 100;
    const idealLaborBenchmark = targetRev * targetRatioIdx;
    const laborGap = idealLaborBenchmark - currentLabor;

    // 2. Bonus Pool logic
    // Bonus = Revenue Increase - Strategic Fee
    const revenueInc = targetRev - currentRev;
    const bonusPool = Math.max(0, revenueInc - stratFee);

    // 3. Efficiency / BPO Investment
    // In Fixed Cost model, budget change is 0. 
    // We show the *Potential* budget growth if ratio was maintained, 
    // OR we show 0 because we decided to fix it.
    // Let's show the "Potential Surplus" (Difference between Ratio-based Budget and Fixed Actuals).
    // If we kept 5.6% admin ratio, we would have X budget. We spent Y (Fixed). X - Y is surplus.
    const currentRate = (currentRev > 0) ? (currentAdmin / currentRev) : 0;
    const targetAdminBudgetStandard = targetRev * currentRate;
    const bpoBudget = targetAdminBudgetStandard - currentAdmin;

    // 4. Update KPI Cards
    elements.displays.laborGap.textContent = formatDiff(laborGap);
    elements.displays.laborGap.className = 'value ' + (laborGap >= 0 ? 'diff-positive' : 'diff-negative');

    elements.displays.bonusPool.textContent = formatMoney(bonusPool);
    elements.displays.bpoBudget.textContent = formatDiff(bpoBudget);

    // 5. Update Comparison Table & P/L
    const currentProfit = currentRev - currentLabor - currentAdmin;

    // Target P/L (Fixed Cost Model)
    // Op Profit (Before Bonus) = Rev - Fee - FixedLabor - FixedAdmin
    const targetStandardProfit = targetRev - stratFee - targetLaborFixed - targetAdminFixed;

    // Net Profit (After Bonus)
    const targetNetProfit = targetStandardProfit - bonusPool;

    updateTable({
        current: { rev: currentRev, fee: 0, labor: currentLabor, admin: currentAdmin, profit: currentProfit, bonus: 0, net: currentProfit },
        target: { rev: targetRev, fee: stratFee, labor: targetLaborFixed, admin: targetAdminFixed, profit: targetStandardProfit, bonus: bonusPool, net: targetNetProfit }
    });

    // 6. Update Chart
    updateChart(currentRev, currentLabor, currentAdmin, currentProfit, targetRev, targetLaborFixed, targetAdminFixed, stratFee, bonusPool, targetNetProfit);

    // 7. Generate Text Report
    generateReport(revenueInc, stratFee, bonusPool);
};

// Text Report Logic
const generateReport = (revInc, fee, bonus) => {
    const textPanel = elements.displays.analysisText;

    const revIncText = formatMoney(revInc);
    const feeText = formatMoney(fee);
    const bonusText = formatMoney(bonus);

    const html = `
    【製造業の「歩留まり改善」ロジック解説】
    1. <strong>増産効果 (Revenue Gain)</strong>: 
       生産高が <span class="highlight-text">${revIncText}</span> 増加しました。
    
    2. <strong>歩留まり向上 (Yield Improvement)</strong>: 
       従来であれば、増収に伴い管理コストや人件費も膨張（歩留まり悪化）しますが、今回は「人件費・事務費の完全固定（定数化）」により、増収分の流出を完全に防ぎました。
    
    3. <strong>戦略的創出 (Strategic Creation)</strong>: 
       その結果、増収分から戦略コスト（${feeText}）のみを引いた <span class="highlight-text">${bonusText}</span> が、純粋な「利益の塊」として抽出されました。これが今回の巨額賞与の正体です。
    `.trim();

    textPanel.innerHTML = html.replace(/\n/g, '<br>');
};

// Render Table
const updateTable = (data) => {
    const tbody = elements.displays.tableBody;
    const rows = [
        { name: "生産高 (Revenue)", curr: data.current.rev, tgt: data.target.rev },
        { name: "戦略変動費 (Strat. Fee)", curr: data.current.fee, tgt: data.target.fee, isCost: true },
        { name: "労務費 (Labor)", curr: data.current.labor, tgt: data.target.labor, isCost: true },
        { name: "事務費 (Admin)", curr: data.current.admin, tgt: data.target.admin, isCost: true },
        { name: "標準営業利益 (Op. Profit)", curr: data.current.profit, tgt: data.target.profit, highlight: true },
        { name: "決算賞与 (Bonus)", curr: data.current.bonus, tgt: data.target.bonus, isApprop: true },
        { name: "最終残存利益 (Net)", curr: data.current.net, tgt: data.target.net, highlight: true }
    ];

    tbody.innerHTML = rows.map(row => {
        const diff = row.tgt - row.curr;
        const diffClass = row.name.includes("Cost") || row.name.includes("Labor") || row.name.includes("Fee")
            ? (diff > 0 ? 'diff-negative' : 'diff-positive')
            : (diff >= 0 ? 'diff-positive' : 'diff-negative');
        const displayClass = row.name.includes("Bonus") ? 'diff-positive' : diffClass;

        return `
            <tr>
                <td>${row.name}</td>
                <td>${formatMoney(row.curr)}</td>
                <td>${formatMoney(row.tgt)}</td>
                <td class="${displayClass}">${formatDiff(diff)}</td>
            </tr>
        `;
    }).join('');
};

// Render Chart
const updateChart = (cRev, cLabor, cAdmin, cProfit, tRev, tLabor, tAdmin, tFee, tBonus, tNet) => {
    const ctx = elements.displays.chartCanvas.getContext('2d');

    if (chartInstance) {
        chartInstance.destroy();
    }

    // Chart Configuration: Stacked Bar to show composition
    chartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['現在 (Current)', '目標 (Target)'],
            datasets: [
                {
                    label: '事務費 (Admin)',
                    data: [cAdmin, tAdmin],
                    backgroundColor: '#94a3b8',
                    stack: 'Stack 0',
                },
                {
                    label: '労務費 (Labor)',
                    data: [cLabor, tLabor],
                    backgroundColor: '#38bdf8',
                    stack: 'Stack 0',
                },
                {
                    label: '戦略費 (Fee)',
                    data: [0, tFee],
                    backgroundColor: '#f87171',
                    stack: 'Stack 0',
                },
                {
                    label: '決算賞与 (Bonus)',
                    data: [0, tBonus],
                    backgroundColor: '#fbbf24',
                    stack: 'Stack 0',
                },
                {
                    label: '最終利益 (Net)',
                    data: [cProfit, tNet],
                    backgroundColor: '#34d399',
                    stack: 'Stack 0',
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'bottom', labels: { color: '#cbd5e1' } },
                tooltip: {
                    callbacks: {
                        label: function (context) {
                            return context.dataset.label + ': ' + formatMoney(context.raw);
                        }
                    }
                }
            },
            scales: {
                x: { ticks: { color: '#cbd5e1' }, grid: { color: 'rgba(255,255,255,0.1)' } },
                y: { ticks: { color: '#cbd5e1' }, grid: { color: 'rgba(255,255,255,0.1)' } }
            }
        }
    });
};

// Bi-directional Logic Handlers
const handleTargetRatioInput = () => {
    // Formula: TargetRevenue = CurrentLabor / (Ratio / 100)
    const ratio = Number(elements.inputs.targetLaborRatio.value) / 100;
    const currentLabor = parseVal(elements.inputs.currentLabor.value);

    if (ratio > 0 && currentLabor > 0) {
        const newRev = currentLabor / ratio;
        // Update Target Revenue (Formatted)
        elements.inputs.targetRevenue.value = formatNumber(Math.floor(newRev));
        // Recalculate everything
        calculate();
    }
};

const handleTargetRevenueInput = () => {
    // Formula: Ratio = (CurrentLabor / TargetRevenue) * 100
    const newRev = parseVal(elements.inputs.targetRevenue.value);
    const currentLabor = parseVal(elements.inputs.currentLabor.value);

    if (newRev > 0 && currentLabor > 0) {
        const newRatio = (currentLabor / newRev) * 100;
        // Update Ratio input
        elements.inputs.targetLaborRatio.value = newRatio.toFixed(2);
        calculate();
    }
};

// Initialization
setupInputFormatting();

// Attach Specific Listeners (Real-time)
elements.inputs.targetLaborRatio.addEventListener('input', handleTargetRatioInput);
elements.inputs.targetRevenue.addEventListener('input', handleTargetRevenueInput);

// Attach General Listeners for other inputs
const otherInputs = [
    elements.inputs.currentRevenue,
    elements.inputs.currentLabor,
    elements.inputs.currentAdmin,
    elements.inputs.strategicFee
];

otherInputs.forEach(input => {
    input.addEventListener('input', () => {
        // If Current Labor changes, should we update Rev or Ratio?
        // User didn't specify. Default capture: update P/L.
        // But since TargetRev/Ratio are linked to CurrentLabor, 
        // we might want to trigger one of the handlers?
        // For simple UX, let's just Calculate. 
        // (Changing Current Labor will shift the Fixed Cost line, changing the Ratio)
        calculate();
    });
});

// Run Initial Calculation
calculate();
