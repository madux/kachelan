    /* ════════════════════════════════════════════════════
      WORKFORCE PLANNING PORTAL — JavaScript Engine
    ════════════════════════════════════════════════════ */

    // ── State ────────────────────────────────────────────
    const WFP = {
      data: null,        // raw API response
      departments: [],
      employees: [],
      currentModel: null,
      currentRecordId: null,
      viewModel: null,
      viewRecordId: null,
      deleteCallback: null,
      activePage: 'dashboard',
    };

    const PAGE_TITLES = {
      dashboard:   'Dashboard',
      analytics:   'Analytics & Reporting',
      performance: 'Performance & Productivity Monitor',
      budget:      'Budget & Cost Planning',
      demand:      'Demand Forecasting',
      supply:      'Supply Analysis',
      gap:         'Gap Analysis',
      recruitment: 'Recruitment Plans',
      training:    'Training & Development',
      succession:  'Succession Planning',
      risk:        'Risk Register',
    };

    // $('#supplypage').on('click', function () {
    //     window.location.href = '/wfp-portal'
    // });

    // ── Helpers ──────────────────────────────────────────
    function rpc(route, params={}) {
      return $.ajax({
        url: route, type: 'POST',
        contentType: 'application/json',
        dataType: 'json',
        data: JSON.stringify({ jsonrpc:'2.0', method:'call', id: Date.now(), params }),
      }).then(r => {
        if (r.error) throw new Error(r.error.data?.message || r.error.message || 'RPC Error');
        return r.result;
      });
    }

    function fmt(n, decimals=0) {
      if (n === null || n === undefined || n === '') return '–';
      const num = parseFloat(n);
      if (isNaN(num)) return n;
      return num.toLocaleString('en-NG', { maximumFractionDigits: decimals, minimumFractionDigits: decimals });
    }

    function fmtMoney(n) {
      if (!n) return '₦0';
      return '₦' + fmt(n, 0);
    }

    function stateBadge(state) {
      const map = {
        draft: ['muted','Draft'], confirmed: ['teal','Confirmed'], approved: ['teal','Approved'],
        submitted: ['blue','Submitted'], active: ['teal','Active'], in_progress: ['blue','In Progress'],
        completed: ['teal','Completed'], cancelled: ['red','Cancelled'], rejected: ['red','Rejected'],
        open: ['amber','Open'], mitigating: ['blue','Mitigating'], resolved: ['teal','Resolved'],
        accepted: ['muted','Accepted'], under_review: ['amber','Under Review'],
      };
      const [cls, label] = map[state] || ['muted', state || '–'];
      return `<span class="badge badge-${cls}">${label}</span>`;
    }

    function riskBadge(lvl) {
      const map = { critical:'red', high:'amber', medium:'blue', low:'teal' };
      return `<span class="badge badge-${map[lvl]||'muted'}">${(lvl||'–').toUpperCase()}</span>`;
    }

    function toast(msg, type='success') {
      const icons = { success:'fa-check-circle', error:'fa-circle-xmark', warning:'fa-triangle-exclamation' };
      const el = $(`<div class="toast ${type}"><i class="fa ${icons[type]}"></i><span>${msg}</span></div>`);
      $('#toast-container').append(el);
      setTimeout(() => el.fadeOut(300, () => el.remove()), 3500);
    }

    function toggleSidebar() {
      $('#sidebar').toggleClass('collapsed');
      const icon = $('#sidebar-toggle-icon');
      icon.toggleClass('fa-chevron-left fa-chevron-right');
    }

    function showPage(name, el) {
      $('.page').removeClass('active').hide();
      $(`#page-${name}`).addClass('active').show();
      $('.nav-item').removeClass('active');
      if (el) $(el).addClass('active');
      else $(`.nav-item[data-page="${name}"]`).addClass('active');
      $('#page-title').text(PAGE_TITLES[name] || name);
      WFP.activePage = name;
      renderPageData(name);
    }

    function closeModal(id) {
      $(`#${id}`).removeClass('open');
    }

    function filterTable(tableId, query) {
      const q = query.toLowerCase();
      $(`#${tableId} tbody tr`).each(function() {
        $(this).toggle($(this).text().toLowerCase().includes(q));
      });
    }

    // ── Data loading ─────────────────────────────────────
    async function loadData(force=false) {
      if (WFP.data && !force) return;
      $('#loading-state').show();
      $('.page').hide().removeClass('active');

      try {
        const result = await rpc('/pms/api/wfp/dashboard');
        console.log("Data output == > ", result)
        WFP.data = result.data || {};
        WFP.departments = result.departments || [];
        WFP.employees   = result.employees   || [];

        const ts = new Date().toLocaleTimeString('en-NG', { hour:'2-digit', minute:'2-digit' });
        $('#data-timestamp').text('Last updated: ' + ts);

        $('#loading-state').hide();
        showPage(WFP.activePage, null);
      } catch(e) {
        $('#loading-state').hide();
        toast('Failed to load data: ' + e.message, 'error');
        // Show dashboard anyway with empty state
        showPage('dashboard', null);
      }
    }

    // ── Render dispatcher ────────────────────────────────
    function renderPageData(name) {
      if (!WFP.data) return;
      const fn = {
        dashboard:   renderDashboard,
        analytics:   renderAnalytics,
        performance: renderPerformancePage,
        budget:      renderBudgetPage,
        demand:      renderDemandPage,
        supply:      renderSupplyPage,
        gap:         renderGapPage,
        recruitment: renderRecruitmentPage,
        training:    renderTrainingPage,
        succession:  renderSuccessionPage,
        risk:        renderRiskPage,
      }[name];
      console.log("What is ==>function == >",name, fn)
      if (fn) fn();
    }

    // ════════════════════════════════════════════════════
    // DASHBOARD RENDER
    // ════════════════════════════════════════════════════
    function renderDashboard() {
      const D = WFP.data;
      const perf = D.performance || [];
      const budget = D.budget || [];
      const supply = D.supply || [];
      const risk   = D.risk   || [];
      const gap    = D.gap    || [];
      const demand = D.demand || [];

      // ── KPIs ──
      const avgUtil   = avg(perf, 'workforce_utilization');
      const avgAbs    = avg(perf, 'absenteeism_rate');
      const avgAttr   = avg(perf, 'attrition_rate');
      const totalHead = sum(supply, 'total_headcount');
      const openVac   = sum(supply, 'vacancies');
      const totalBudg = sum(budget, 'total_budget');
      const totalAct  = sum(budget, 'total_actual');
      const openRisks = risk.filter(r => r.state === 'open').length;

      const kpis = [
        { label:'Total Headcount',   value: fmt(totalHead), icon:'fa-users',               cls:'' },
        { label:'Open Vacancies',    value: fmt(openVac),   icon:'fa-user-slash',           cls: openVac>0?'amber':'' },
        { label:'Avg Utilization',   value: avgUtil+'%',    icon:'fa-chart-line',           cls: avgUtil<60?'red':'' },
        { label:'Absenteeism Rate',  value: avgAbs+'%',     icon:'fa-user-xmark',           cls: avgAbs>5?'red':avgAbs>3?'amber':'' },
        { label:'Attrition Rate',    value: avgAttr+'%',    icon:'fa-person-walking-arrow-right', cls: avgAttr>15?'red':avgAttr>10?'amber':'' },
        { label:'Workforce Budget',  value: fmtMoney(totalBudg), icon:'fa-coins',           cls:'blue' },
        { label:'Actual Spend',      value: fmtMoney(totalAct),  icon:'fa-money-bill-wave', cls:'amber' },
        { label:'Open Risks',        value: fmt(openRisks), icon:'fa-shield-halved',        cls: openRisks>3?'red':openRisks>0?'amber':'' },
      ];
      renderKPIGrid('#kpi-grid', kpis);

      // ── Performance bars ──
      if (perf.length) {
        const latest = perf[0];
        const bars = [
          { label:'Workforce Utilization', val: latest.workforce_utilization, max:100, cls:''},
          { label:'Efficiency Index',      val: latest.efficiency_index,      max:100, cls:''},
          { label:'Avg Output Score',      val: latest.avg_output_score,      max:100, cls:'blue'},
          { label:'Absenteeism Rate',      val: latest.absenteeism_rate,      max:20,  cls: latest.absenteeism_rate>5?'red':'amber'},
        ];
        $('#dash-perf-bars').html(bars.map(b => barItem(b.label, b.val, b.val+'%', b.max, b.cls)).join(''));
      }

      // ── Budget ──
      if (budget.length) {
        const bp = budget[0];
        const items = [
          { name:'Payroll',    bud: bp.payroll_budget,  act: bp.payroll_actual },
          { name:'Benefits',   bud: bp.benefits_budget, act: bp.benefits_actual },
          { name:'Training',   bud: bp.training_budget, act: bp.training_actual },
          { name:'Overtime',   bud: bp.overtime_budget, act: bp.overtime_actual },
        ];
        $('#dash-budget-body').html(items.map(i => budgetItem(i.name, i.bud, i.act)).join(''));
      }

      // ── Demographics ──
      if (supply.length) {
        const sa = supply[0];
        $('#dash-demographics').html(`
          <div class="stat-row" style="margin-bottom:12px">
            <div class="stat-item"><div class="s-val">${fmt(sa.total_headcount)}</div><div class="s-lbl">Total Staff</div></div>
            <div class="stat-divider"></div>
            <div class="stat-item"><div class="s-val">${fmt(sa.avg_age,1)}</div><div class="s-lbl">Avg Age</div></div>
            <div class="stat-divider"></div>
            <div class="stat-item"><div class="s-val">${fmt(sa.avg_experience_years,1)}y</div><div class="s-lbl">Avg Exp</div></div>
          </div>
          <div class="bar-list">
            ${barItem('Under 30', sa.pct_under_30, sa.pct_under_30+'%', 100, 'blue')}
            ${barItem('30 – 40',  sa.pct_30_to_40, sa.pct_30_to_40+'%', 100, '')}
            ${barItem('40 – 50',  sa.pct_40_to_50, sa.pct_40_to_50+'%', 100, 'amber')}
            ${barItem('Over 50',  sa.pct_over_50,  sa.pct_over_50+'%',  100, 'red')}
          </div>
          <div style="margin-top:12px;display:flex;gap:16px">
            ${barItem('Male', sa.pct_male, sa.pct_male+'%', 100, 'blue')}
            ${barItem('Female', sa.pct_female, sa.pct_female+'%', 100, 'amber')}
          </div>
        `);
      }

      // ── Top risks ──
      if (risk.length) {
        const top5 = risk.filter(r=>r.state==='open').sort((a,b)=>(b.risk_score||0)-(a.risk_score||0)).slice(0,5);
        if (top5.length) {
          $('#dash-risks').html(top5.map(r => `
            <div class="risk-card">
              <div class="risk-level-icon ${r.risk_level}">${r.risk_level?r.risk_level[0].toUpperCase():'?'}</div>
              <div class="risk-info">
                <div class="risk-title-text">${r.risk_title||r.name}</div>
                <div class="risk-meta-text">${r.risk_type||''} · ${r.department||''} · ${r.employees_at_risk||0} at risk</div>
              </div>
              ${riskBadge(r.risk_level)}
            </div>
          `).join(''));
        }
      }

      // ── Gap table ──
      const gapTbody = gap.slice(0,5).map(g => `
        <tr>
          <td class="td-mono">${g.name}</td>
          <td>${g.period}</td>
          <td>${fmt(g.total_demand)}</td>
          <td>${fmt(g.total_supply)}</td>
          <td style="color:${g.total_gap>0?'var(--red)':'var(--teal)'};font-weight:700;font-family:var(--mono)">${fmt(g.total_gap)}</td>
          <td>${stateBadge(g.state)}</td>
        </tr>
      `).join('') || '<tr><td colspan="6" style="text-align:center;color:var(--text-3)">No data</td></tr>';
      $('#dash-gap-table tbody').html(gapTbody);

      // ── Demand table ──
      const demTbody = demand.slice(0,5).map(d => `
        <tr>
          <td>${d.title||d.name}</td>
          <td class="td-mono">${d.forecast_year||d.period||''}</td>
          <td>${fmt(d.current_headcount)}</td>
          <td>${fmt(d.projected_headcount)}</td>
          <td style="color:${d.net_demand>0?'var(--red)':'var(--teal)'};font-weight:700;font-family:var(--mono)">${fmt(d.net_demand)}</td>
        </tr>
      `).join('') || '<tr><td colspan="5" style="text-align:center;color:var(--text-3)">No data</td></tr>';
      $('#dash-demand-table tbody').html(demTbody);
    }

    // ════ ANALYTICS ════
    function renderAnalytics() {
      const D = WFP.data;
      const perf = D.performance || [];
      const recr = D.recruitment || [];

      // KPIs
      const avgAttr = avg(perf, 'attrition_rate');
      const avgAbs  = avg(perf, 'absenteeism_rate');
      const avgUtil = avg(perf, 'workforce_utilization');
      const avgCPH  = avg(recr, 'cost_per_hire');
      renderKPIGrid('#analytics-kpi', [
        { label:'Avg Attrition Rate',    value: avgAttr+'%',    icon:'fa-person-walking-arrow-right', cls: avgAttr>15?'red':'amber' },
        { label:'Avg Absenteeism',       value: avgAbs+'%',     icon:'fa-user-xmark', cls: avgAbs>5?'red':'' },
        { label:'Avg Utilization',       value: avgUtil+'%',    icon:'fa-chart-line', cls:'' },
        { label:'Avg Cost per Hire',     value: fmtMoney(avgCPH), icon:'fa-sack-dollar', cls:'blue' },
      ]);

      // Attrition chart
      if (perf.length) {
        $('#attrition-chart').html(perf.slice(0,6).reverse().map(p =>
          barItem(p.period||p.title, p.attrition_rate, p.attrition_rate+'%', 30, p.attrition_rate>15?'red':'amber')
        ).join(''));
      } else {
        $('#attrition-chart').html('<div class="empty-state"><i class="fa fa-chart-bar"></i><p>No attrition data</p></div>');
      }

      // Cost per hire
      if (recr.length) {
        const max = Math.max(...recr.map(r=>r.cost_per_hire||0)) || 1;
        $('#cost-hire-chart').html(recr.slice(0,6).map(r =>
          barItem(r.title||r.name, r.cost_per_hire, fmtMoney(r.cost_per_hire), max, 'blue')
        ).join(''));
      } else {
        $('#cost-hire-chart').html('<div class="empty-state"><i class="fa fa-sack-dollar"></i><p>No recruitment data</p></div>');
      }

      // Demographics
      const supply = D.supply || [];
      if (supply.length) {
        const sa = supply[0];
        $('#analytics-demographics').html(`
          <div class="donut-wrap" style="margin-bottom:16px">
            ${svgDonut(sa.pct_male||0, '#4FC3F7', '#00C9A7', 70)}
            <div class="donut-legend">
              <div class="donut-leg-item"><div class="donut-leg-dot" style="background:#4FC3F7"></div>Male: <strong style="color:var(--text-1)">${fmt(sa.pct_male,1)}%</strong></div>
              <div class="donut-leg-item"><div class="donut-leg-dot" style="background:#00C9A7"></div>Female: <strong style="color:var(--text-1)">${fmt(sa.pct_female,1)}%</strong></div>
              <div class="donut-leg-item"><div class="donut-leg-dot" style="background:rgba(255,255,255,0.1)"></div>Avg Age: <strong style="color:var(--text-1)">${fmt(sa.avg_age,1)}</strong></div>
              <div class="donut-leg-item"><div class="donut-leg-dot" style="background:var(--amber)"></div>High Perf: <strong style="color:var(--text-1)">${fmt(sa.pct_high_performers,1)}%</strong></div>
              <div class="donut-leg-item"><div class="donut-leg-dot" style="background:var(--red)"></div>Retirement Risk: <strong style="color:var(--text-1)">${sa.retirement_risk_count}</strong></div>
            </div>
          </div>
          <div class="bar-list">
            ${barItem('Under 30',sa.pct_under_30,sa.pct_under_30+'%',100,'blue')}
            ${barItem('30–40',sa.pct_30_to_40,sa.pct_30_to_40+'%',100,'')}
            ${barItem('40–50',sa.pct_40_to_50,sa.pct_40_to_50+'%',100,'amber')}
            ${barItem('Over 50',sa.pct_over_50,sa.pct_over_50+'%',100,'red')}
          </div>
        `);
      } else {
        $('#analytics-demographics').html('<div class="empty-state"><i class="fa fa-users"></i><p>No supply data</p></div>');
      }

      // Productivity sparklines
      if (perf.length) {
        const rows = [
          { label:'Utilization',    key:'workforce_utilization', color:'var(--teal)' },
          { label:'Efficiency',     key:'efficiency_index',      color:'var(--blue-acc)' },
          { label:'Output Score',   key:'avg_output_score',      color:'var(--amber)' },
          { label:'Absenteeism',    key:'absenteeism_rate',      color:'var(--red)' },
        ];
        const reversed = perf.slice(0,8).reverse();
        const maxVals = {};
        rows.forEach(r => maxVals[r.key] = Math.max(...reversed.map(p=>p[r.key]||0), 1));
        $('#productivity-sparklines').html(rows.map(r => `
          <div class="sparkline-row">
            <div class="sparkline-label">${r.label}</div>
            <div class="sparkline-bars">
              ${reversed.map(p => {
                const h = Math.round(((p[r.key]||0)/maxVals[r.key])*32);
                return `<div class="sparkline-bar" style="height:${h}px;background:${r.color};opacity:0.8;" title="${p.period}: ${fmt(p[r.key],1)}"></div>`;
              }).join('')}
            </div>
            <div class="sparkline-val">${fmt(reversed[reversed.length-1]?.[r.key]||0,1)}%</div>
          </div>
        `).join(''));
      }

      // All records table
      renderAllRecordsTable();
    }

    function renderAllRecordsTable() {
      const D = WFP.data;
      const rows = [];
      function addRows(type, arr, getTitle) {
        (arr||[]).forEach(r => rows.push({ type, r, title: getTitle(r) }));
      }
      addRows('performance', D.performance, r=>r.title||r.name);
      addRows('budget',      D.budget,      r=>r.title||r.name);
      addRows('risk',        D.risk,        r=>r.risk_title||r.name);
      addRows('gap',         D.gap,         r=>r.title||r.name);
      addRows('demand',      D.demand,      r=>r.title||r.name);
      addRows('recruitment', D.recruitment, r=>r.title||r.name);
      addRows('succession',  D.succession,  r=>r.title||r.name);

      const MODEL_MAP = {
        performance:'wfp.performance.monitor', budget:'wfp.budget.plan',
        risk:'wfp.risk.register', gap:'wfp.gap.analysis', demand:'wfp.demand.forecast',
        recruitment:'wfp.recruitment.plan', succession:'wfp.succession.plan',
      };

      $('#analytics-all-table tbody').html(rows.map(({type, r, title}) => `
        <tr data-type="${type}">
          <td><span class="badge badge-blue">${type.toUpperCase()}</span></td>
          <td class="td-mono">${r.name||'–'}</td>
          <td>${r.department||'–'}</td>
          <td>${r.period||r.forecast_year||'–'}</td>
          <td>${stateBadge(r.state)}</td>
          <td>${r.created_by||'–'}</td>
          <td class="td-mono">${r.create_date||'–'}</td>
          <td>
            <button class="btn btn-outline btn-sm" onclick="openEditModal('${MODEL_MAP[type]}',${r.id})"><i class="fa fa-pen"></i></button>
            <button class="btn btn-danger btn-sm" onclick="confirmDelete('${MODEL_MAP[type]}',${r.id},'${r.name}')"><i class="fa fa-trash"></i></button>
          </td>
        </tr>
      `).join('') || '<tr><td colspan="8" style="text-align:center;color:var(--text-3)">No records</td></tr>');
    }

    function filterAnalyticsTable() {
      const q = $('#analytics-search').val().toLowerCase();
      const type = $('#analytics-type-filter').val();
      $('#analytics-all-table tbody tr').each(function() {
        const matchQ = !q || $(this).text().toLowerCase().includes(q);
        const matchT = !type || $(this).data('type') === type;
        $(this).toggle(matchQ && matchT);
      });
    }

    // ════ PERFORMANCE PAGE ════
    function renderPerformancePage() {
      const perf = WFP.data.performance || [];
      renderKPIGrid('#perf-kpi', [
        { label:'Avg Utilization',  value: avg(perf,'workforce_utilization')+'%', icon:'fa-chart-line', cls:'' },
        { label:'Avg Absenteeism',  value: avg(perf,'absenteeism_rate')+'%',     icon:'fa-user-xmark', cls: avg(perf,'absenteeism_rate')>5?'red':'' },
        { label:'Avg Attrition',    value: avg(perf,'attrition_rate')+'%',       icon:'fa-person-walking-arrow-right', cls: avg(perf,'attrition_rate')>15?'red':'amber' },
        { label:'Avg Output Score', value: avg(perf,'avg_output_score')+'%',     icon:'fa-star', cls:'blue' },
        { label:'Reports',          value: fmt(perf.length),                      icon:'fa-file-lines', cls:'' },
      ]);
      $('#perf-table tbody').html(perf.map(p => `
        <tr>
          <td class="td-mono">${p.name}</td>
          <td>${p.department||'–'}</td>
          <td>${p.period||'–'}</td>
          <td style="font-weight:700">${fmt(p.total_headcount)}</td>
          <td style="color:${p.workforce_utilization<60?'var(--red)':'var(--teal)'}">${fmt(p.workforce_utilization,1)}%</td>
          <td style="color:${p.absenteeism_rate>5?'var(--red)':p.absenteeism_rate>3?'var(--amber)':'var(--text-1)'}">${fmt(p.absenteeism_rate,2)}%</td>
          <td style="color:${p.attrition_rate>15?'var(--red)':p.attrition_rate>10?'var(--amber)':'var(--text-1)'}">${fmt(p.attrition_rate,2)}%</td>
          <td>${fmt(p.efficiency_index,1)}%</td>
          <td>${stateBadge(p.state)}</td>
          <td>
            <button class="btn btn-teal btn-sm" onclick="openEditModal('wfp.performance.monitor',${p.id})"><i class="fa fa-pen"></i></button>
            <button class="btn btn-danger btn-sm" onclick="confirmDelete('wfp.performance.monitor',${p.id},'${p.name}')"><i class="fa fa-trash"></i></button>
          </td>
        </tr>
      `).join('') || '<tr><td colspan="10" style="text-align:center;color:var(--text-3)">No performance records yet. <a href="#" onclick="openCreateModal(\'wfp.performance.monitor\')" style="color:var(--teal)">Create one?</a></td></tr>');
    }

    // ════ BUDGET PAGE ════
    function renderBudgetPage() {
      const budget = WFP.data.budget || [];
      renderKPIGrid('#budget-kpi', [
        { label:'Total Budget',   value: fmtMoney(sum(budget,'total_budget')),  icon:'fa-coins',           cls:'blue' },
        { label:'Total Spend',    value: fmtMoney(sum(budget,'total_actual')),  icon:'fa-money-bill-wave', cls:'amber' },
        { label:'Total Variance', value: fmtMoney(sum(budget,'total_variance')),icon:'fa-balance-scale',   cls: sum(budget,'total_variance')<0?'red':'' },
        { label:'Budget Plans',   value: fmt(budget.length),                    icon:'fa-file-invoice-dollar', cls:'' },
      ]);

      // Budget chart
      if (budget.length) {
        const bp = budget[0];
        const items = [
          { name:'Payroll',    bud:bp.payroll_budget,    act:bp.payroll_actual },
          { name:'Benefits',   bud:bp.benefits_budget,   act:bp.benefits_actual },
          { name:'Training',   bud:bp.training_budget,   act:bp.training_actual },
          { name:'Overtime',   bud:bp.overtime_budget,   act:bp.overtime_actual },
          { name:'Recruitment',bud:bp.recruitment_budget,act:0 },
        ];
        $('#budget-chart-body').html(items.map(i => budgetItem(i.name, i.bud, i.act)).join(''));
      } else {
        $('#budget-chart-body').html('<div class="empty-state"><i class="fa fa-coins"></i><p>No budget data</p></div>');
      }

      $('#budget-table tbody').html(budget.map(b => {
        const varClass = b.total_variance < 0 ? 'var(--red)' : 'var(--teal)';
        return `<tr>
          <td class="td-mono">${b.name}</td>
          <td>${b.title||'–'}</td>
          <td>${b.period||'–'}</td>
          <td style="font-family:var(--mono)">${fmtMoney(b.total_budget)}</td>
          <td style="font-family:var(--mono);color:var(--amber)">${fmtMoney(b.total_actual)}</td>
          <td style="font-family:var(--mono);color:${varClass}">${fmtMoney(b.total_variance)}</td>
          <td>
            <div style="display:flex;align-items:center;gap:6px">
              <div style="flex:1;height:5px;background:rgba(255,255,255,0.1);border-radius:3px;overflow:hidden">
                <div style="height:100%;width:${Math.min(b.budget_utilisation||0,100)}%;background:${(b.budget_utilisation||0)>90?'var(--red)':(b.budget_utilisation||0)>70?'var(--amber)':'var(--teal)'};border-radius:3px"></div>
              </div>
              <span style="font-size:11px;font-family:var(--mono);color:var(--text-2)">${fmt(b.budget_utilisation,1)}%</span>
            </div>
          </td>
          <td>${stateBadge(b.state)}</td>
          <td>
            <button class="btn btn-teal btn-sm" onclick="openEditModal('wfp.budget.plan',${b.id})"><i class="fa fa-pen"></i></button>
            <button class="btn btn-danger btn-sm" onclick="confirmDelete('wfp.budget.plan',${b.id},'${b.name}')"><i class="fa fa-trash"></i></button>
          </td>
        </tr>`;
      }).join('') || '<tr><td colspan="9" style="text-align:center;color:var(--text-3)">No budget plans yet.</td></tr>');
    }

    // ════ DEMAND PAGE ════
    function renderDemandPage() {
      const dem = WFP.data.demand || [];
      $('#demand-table tbody').html(dem.map(d => `
        <tr>
          <td class="td-mono">${d.name}</td>
          <td>${d.title||'–'}</td>
          <td>${d.department||'–'}</td>
          <td>${d.forecast_year||d.period||'–'}</td>
          <td style="font-family:var(--mono)">${fmt(d.current_headcount)}</td>
          <td style="font-family:var(--mono)">${fmt(d.projected_headcount)}</td>
          <td style="color:${d.net_demand>0?'var(--red)':'var(--teal)'};font-weight:700;font-family:var(--mono)">${fmt(d.net_demand)}</td>
          <td style="font-family:var(--mono)">${fmtMoney(d.budget_projection)}</td>
          <td>${stateBadge(d.state)}</td>
          <td>
            <button class="btn btn-teal btn-sm" onclick="openEditModal('wfp.demand.forecast',${d.id})"><i class="fa fa-pen"></i></button>
            <button class="btn btn-danger btn-sm" onclick="confirmDelete('wfp.demand.forecast',${d.id},'${d.name}')"><i class="fa fa-trash"></i></button>
          </td>
        </tr>
      `).join('') || '<tr><td colspan="10" style="text-align:center;color:var(--text-3)">No demand forecasts yet.</td></tr>');
    }

    // ════ SUPPLY PAGE ════
    function renderSupplyPage() {
      const sup = WFP.data.supply || [];
      console.log("which one be WFP ====>", sup)
      $('#supply-table tbody').html(sup.map(s => `
        <tr>
          <td class="td-mono">${s.name}</td>
          <td>${s.department||'–'}</td>
          <td>${s.period||'–'}</td>
          <td style="font-weight:700">${fmt(s.total_headcount)}</td>
          <td style="color:${s.vacancies>0?'var(--amber)':'var(--teal)'}">${fmt(s.vacancies)}</td>
          <td>${fmt(s.avg_age,1)}</td>
          <td style="color:var(--teal)">${fmt(s.pct_high_performers,1)}%</td>
          <td style="color:${s.retirement_risk_count>0?'var(--red)':'var(--text-2)'}">${fmt(s.retirement_risk_count)}</td>
          <td>${stateBadge(s.state)}</td>
          <td>
            <button class="btn btn-teal btn-sm" onclick="openEditModal('wfp.supply.analysis',${s.id})"><i class="fa fa-pen"></i></button>
            <button class="btn btn-danger btn-sm" onclick="confirmDelete('wfp.supply.analysis',${s.id},'${s.name}')"><i class="fa fa-trash"></i></button>
          </td>
        </tr>
      `).join('') || '<tr><td colspan="10" style="text-align:center;color:var(--text-3)">No supply analyses yet.</td></tr>');
    }

    // ════ GAP PAGE ════
    function renderGapPage() {
      const gap = WFP.data.gap || [];
      $('#gap-table tbody').html(gap.map(g => `
        <tr>
          <td class="td-mono">${g.name}</td>
          <td>${g.title||'–'}</td>
          <td>${g.department||'–'}</td>
          <td>${g.period||'–'}</td>
          <td style="font-family:var(--mono)">${fmt(g.total_demand)}</td>
          <td style="font-family:var(--mono)">${fmt(g.total_supply)}</td>
          <td style="color:${g.total_gap>0?'var(--red)':'var(--teal)'};font-weight:700;font-family:var(--mono)">${fmt(g.total_gap)}</td>
          <td style="color:${g.shortage_roles>0?'var(--red)':'var(--text-2)'}">${fmt(g.shortage_roles)}</td>
          <td style="color:${g.critical_risk_roles>0?'var(--red)':'var(--text-2)'}">${fmt(g.critical_risk_roles)}</td>
          <td>${stateBadge(g.state)}</td>
          <td>
            <button class="btn btn-teal btn-sm" onclick="openEditModal('wfp.gap.analysis',${g.id})"><i class="fa fa-pen"></i></button>
            <button class="btn btn-danger btn-sm" onclick="confirmDelete('wfp.gap.analysis',${g.id},'${g.name}')"><i class="fa fa-trash"></i></button>
          </td>
        </tr>
      `).join('') || '<tr><td colspan="11" style="text-align:center;color:var(--text-3)">No gap analyses yet.</td></tr>');
    }

    // ════ RECRUITMENT PAGE ════
    function renderRecruitmentPage() {
      const rec = WFP.data.recruitment || [];
      $('#recruitment-table tbody').html(rec.map(r => `
        <tr>
          <td class="td-mono">${r.name}</td>
          <td>${r.title||'–'}</td>
          <td>${r.department||'–'}</td>
          <td>${r.hiring_strategy||'–'}</td>
          <td style="font-weight:700">${fmt(r.total_positions)}</td>
          <td style="font-family:var(--mono)">${fmtMoney(r.total_budget)}</td>
          <td style="font-family:var(--mono);color:var(--amber)">${fmtMoney(r.actual_spend)}</td>
          <td class="td-mono">${r.date_required||'–'}</td>
          <td>${stateBadge(r.state)}</td>
          <td>
            <button class="btn btn-teal btn-sm" onclick="openEditModal('wfp.recruitment.plan',${r.id})"><i class="fa fa-pen"></i></button>
            <button class="btn btn-danger btn-sm" onclick="confirmDelete('wfp.recruitment.plan',${r.id},'${r.name}')"><i class="fa fa-trash"></i></button>
          </td>
        </tr>
      `).join('') || '<tr><td colspan="10" style="text-align:center;color:var(--text-3)">No recruitment plans yet.</td></tr>');
    }

    // ════ TRAINING PAGE ════
    function renderTrainingPage() {
      // Training data not in dashboard route — fetch on demand from all models table
      // Use analytics all records filtered
      const training = (WFP.data.training || []);
      if (!training.length) {
        $('#training-table tbody').html('<tr><td colspan="9" style="text-align:center;color:var(--text-3)">No training plans. <a href="#" onclick="openCreateModal(\'wfp.training.plan\')" style="color:var(--teal)">Create one</a></td></tr>');
      } else {
        $('#training-table tbody').html(training.map(t => `<tr>
          <td class="td-mono">${t.name}</td><td>${t.program_name||t.title||'–'}</td>
          <td>${t.department||'–'}</td><td>${t.training_type||'–'}</td>
          <td>${fmt(t.target_employees||0)}</td><td>${fmtMoney(t.budget||0)}</td>
          <td class="td-mono">${t.target_date||'–'}</td><td>${stateBadge(t.state)}</td>
          <td>
            <button class="btn btn-teal btn-sm" onclick="openEditModal('wfp.training.plan',${t.id})"><i class="fa fa-pen"></i></button>
            <button class="btn btn-danger btn-sm" onclick="confirmDelete('wfp.training.plan',${t.id},'${t.name}')"><i class="fa fa-trash"></i></button>
          </td>
        </tr>`).join(''));
      }
    }

    // ════ SUCCESSION PAGE ════
    function renderSuccessionPage() {
      const suc = WFP.data.succession || [];
      $('#succession-table tbody').html(suc.map(s => `
        <tr>
          <td class="td-mono">${s.name}</td>
          <td>${s.title||'–'}</td>
          <td>${s.critical_role||'–'}</td>
          <td>${s.role_criticality||'–'}</td>
          <td>${s.department||'–'}</td>
          <td>${s.incumbent||'–'}</td>
          <td class="td-mono">${s.expected_vacancy_date||'–'}</td>
          <td>${riskBadge(s.succession_risk)}</td>
          <td style="font-weight:700">${fmt(s.candidate_count)}</td>
          <td>${stateBadge(s.state)}</td>
          <td>
            <button class="btn btn-teal btn-sm" onclick="openEditModal('wfp.succession.plan',${s.id})"><i class="fa fa-pen"></i></button>
            <button class="btn btn-danger btn-sm" onclick="confirmDelete('wfp.succession.plan',${s.id},'${s.name}')"><i class="fa fa-trash"></i></button>
          </td>
        </tr>
      `).join('') || '<tr><td colspan="11" style="text-align:center;color:var(--text-3)">No succession plans yet.</td></tr>');
    }

    // ════ RISK PAGE ════
    function renderRiskPage() {
      const risk = WFP.data.risk || [];
      const open   = risk.filter(r=>r.state==='open').length;
      const crit   = risk.filter(r=>r.risk_level==='critical').length;
      const high   = risk.filter(r=>r.risk_level==='high').length;
      const avgProb= avg(risk,'probability_pct');
      renderKPIGrid('#risk-kpi', [
        { label:'Open Risks',     value: fmt(open), icon:'fa-circle-exclamation', cls: open>0?'red':'' },
        { label:'Critical',       value: fmt(crit), icon:'fa-fire',               cls: crit>0?'red':'' },
        { label:'High Risk',      value: fmt(high), icon:'fa-triangle-exclamation', cls: high>0?'amber':'' },
        { label:'Avg Probability',value: avgProb+'%', icon:'fa-percent',           cls:'blue' },
        { label:'Total Records',  value: fmt(risk.length), icon:'fa-list',         cls:'' },
      ]);

      $('#risk-table tbody').html(risk.map(r => `
        <tr>
          <td class="td-mono">${r.name}</td>
          <td>${r.risk_title||'–'}</td>
          <td>${r.risk_type||'–'}</td>
          <td>${r.department||'–'}</td>
          <td>${riskBadge(r.risk_level)}</td>
          <td style="color:${r.employees_at_risk>10?'var(--red)':'var(--text-1)'};font-weight:700">${fmt(r.employees_at_risk)}</td>
          <td>${fmt(r.probability_pct,1)}%</td>
          <td style="font-family:var(--mono)">${fmtMoney(r.estimated_impact)}</td>
          <td>${stateBadge(r.state)}</td>
          <td>
            <button class="btn btn-teal btn-sm" onclick="openEditModal('wfp.risk.register',${r.id})"><i class="fa fa-pen"></i></button>
            <button class="btn btn-danger btn-sm" onclick="confirmDelete('wfp.risk.register',${r.id},'${r.name}')"><i class="fa fa-trash"></i></button>
          </td>
        </tr>
      `).join('') || '<tr><td colspan="10" style="text-align:center;color:var(--text-3)">No risk records yet.</td></tr>');

      // Heatmap
      const sorted = [...risk].sort((a,b)=>(b.risk_score||0)-(a.risk_score||0)).slice(0,7);
      if (sorted.length) {
        $('#risk-heatmap').html(sorted.map(r => `
          <div class="risk-card">
            <div class="risk-level-icon ${r.risk_level}">${(r.risk_level||'?')[0].toUpperCase()}</div>
            <div class="risk-info">
              <div class="risk-title-text">${r.risk_title||r.name}</div>
              <div class="risk-meta-text">${r.risk_type||''} · ${r.employees_at_risk||0} at risk · ${fmt(r.probability_pct,0)}% prob</div>
            </div>
            ${r.mitigation_status ? `<span class="badge badge-muted" style="font-size:9px">${r.mitigation_status}</span>` : ''}
          </div>
        `).join(''));
      } else {
        $('#risk-heatmap').html('<div class="empty-state"><i class="fa fa-shield"></i><p>No risks recorded</p></div>');
      }
    }

    // ════════════════════════════════════════════════════
    // FORM DEFINITIONS — for each model
    // ════════════════════════════════════════════════════
    const FORM_DEFS = {
      'wfp.demand.forecast': {
        icon:'fa-binoculars', title:'Demand Forecast', color:'var(--teal)',
        tabs:[
          { id:'main', label:'General', fields:[
            { key:'title',           label:'Forecast Title',   type:'text',   req:true, span:2 },
            { key:'forecast_year',   label:'Period / Year',    type:'text',   req:true },
            { key:'department_id',   label:'Department',       type:'dept' },
            { key:'current_headcount',  label:'Current Headcount', type:'number' },
            { key:'projected_headcount',label:'Projected Headcount', type:'number' },
            { key:'budget_projection',  label:'Budget Projection (₦)', type:'number' },
            { key:'state',           label:'Status',           type:'select', opts:[['draft','Draft'],['submitted','Submitted'],['approved','Approved']] },
          ]},
          { id:'notes', label:'Rationale', fields:[
            { key:'key_projects',           label:'Key Projects / Programs', type:'textarea', span:2 },
            { key:'technology_change_factor',label:'Technology Change Factor',type:'textarea', span:2 },
          ]},
        ],
      },
      'wfp.supply.analysis': {
        icon:'fa-users', title:'Supply Analysis', color:'var(--teal)',
        tabs:[
          { id:'main', label:'General', fields:[
            { key:'period',           label:'Period / Year',   type:'text',   req:true },
            { key:'department_id',    label:'Department',      type:'dept' },
            { key:'total_headcount',  label:'Total Headcount', type:'number' },
            { key:'vacancies',        label:'Vacancies',       type:'number' },
            { key:'permanent_staff',  label:'Permanent Staff', type:'number' },
            { key:'contract_staff',   label:'Contract Staff',  type:'number' },
            { key:'state',            label:'Status',          type:'select', opts:[['draft','Draft'],['confirmed','Confirmed'],['approved','Approved']] },
          ]},
          { id:'demo', label:'Demographics', fields:[
            { key:'avg_age',      label:'Average Age',       type:'decimal' },
            { key:'pct_under_30', label:'Under 30 (%)',      type:'decimal' },
            { key:'pct_30_to_40', label:'30 – 40 (%)',       type:'decimal' },
            { key:'pct_40_to_50', label:'40 – 50 (%)',       type:'decimal' },
            { key:'pct_over_50',  label:'Over 50 (%)',       type:'decimal' },
            { key:'male_count',   label:'Male Count',        type:'number' },
            { key:'female_count', label:'Female Count',      type:'number' },
            { key:'retirement_risk_count', label:'Retirement Risk (≥55)', type:'number' },
          ]},
          { id:'perf', label:'Performance', fields:[
            { key:'avg_experience_years',  label:'Avg Experience (Years)', type:'decimal' },
            { key:'pct_degree_qualified',  label:'Degree Qualified (%)',   type:'decimal' },
            { key:'pct_high_performers',   label:'High Performers (%)',    type:'decimal' },
            { key:'pct_meets_expectation', label:'Meets Expectation (%)',  type:'decimal' },
            { key:'pct_below_expectation', label:'Below Expectation (%)', type:'decimal' },
          ]},
        ],
      },
      'wfp.gap.analysis': {
        icon:'fa-arrows-left-right', title:'Gap Analysis', color:'var(--amber)',
        tabs:[
          { id:'main', label:'General', fields:[
            { key:'title',        label:'Analysis Title', type:'text', req:true, span:2 },
            { key:'period',       label:'Period / Year',  type:'text', req:true },
            { key:'department_id',label:'Department',     type:'dept' },
            { key:'total_demand', label:'Total Demand',   type:'number' },
            { key:'total_supply', label:'Total Supply',   type:'number' },
            { key:'date',         label:'Analysis Date',  type:'date' },
            { key:'state',        label:'Status',         type:'select', opts:[['draft','Draft'],['confirmed','Confirmed'],['approved','Approved']] },
          ]},
        ],
      },
      'wfp.recruitment.plan': {
        icon:'fa-user-plus', title:'Recruitment Plan', color:'var(--teal)',
        tabs:[
          { id:'main', label:'General', fields:[
            { key:'title',           label:'Plan Title',       type:'text',   req:true, span:2 },
            { key:'period',          label:'Period / Year',    type:'text',   req:true },
            { key:'department_id',   label:'Department',       type:'dept' },
            { key:'hiring_strategy', label:'Hiring Strategy',  type:'select',
              opts:[['external','External Hire'],['internal','Internal Promotion'],['graduate','Graduate Recruitment'],['contract','Contract Staff'],['outsource','Outsourcing'],['mixed','Mixed Strategy']] },
            { key:'total_positions', label:'Total Positions',  type:'number' },
            { key:'date_required',   label:'Target Date',      type:'date' },
            { key:'cost_per_hire',   label:'Est. Cost per Hire (₦)', type:'number' },
            { key:'total_budget',    label:'Total Budget (₦)', type:'number' },
            { key:'actual_spend',    label:'Actual Spend (₦)', type:'number' },
            { key:'state',           label:'Status',           type:'select',
              opts:[['draft','Draft'],['submitted','Submitted'],['approved','Approved'],['in_progress','In Progress'],['completed','Completed'],['cancelled','Cancelled']] },
          ]},
          { id:'notes', label:'Strategy', fields:[
            { key:'sourcing_strategy', label:'Sourcing Strategy & Channels', type:'textarea', span:2 },
          ]},
        ],
      },
      'wfp.training.plan': {
        icon:'fa-graduation-cap', title:'Training Plan', color:'var(--blue-acc)',
        tabs:[
          { id:'main', label:'General', fields:[
            { key:'program_name',   label:'Training Program', type:'text',   req:true, span:2 },
            { key:'period',         label:'Period / Year',    type:'text',   req:true },
            { key:'department_id',  label:'Target Department',type:'dept' },
            { key:'training_type',  label:'Training Type',    type:'select',
              opts:[['upskill','Upskilling'],['reskill','Reskilling'],['leadership','Leadership Dev'],['compliance','Compliance'],['onboarding','Onboarding'],['technical','Technical'],['digital','Digital']] },
            { key:'target_employees',label:'Target Employees',type:'number' },
            { key:'duration_days',   label:'Duration (Days)', type:'decimal' },
            { key:'target_date',     label:'Target Date',     type:'date' },
            { key:'budget',          label:'Budget (₦)',       type:'number' },
            { key:'actual_cost',     label:'Actual Cost (₦)', type:'number' },
            { key:'provider',        label:'Training Provider',type:'text' },
            { key:'venue',           label:'Venue / Mode',    type:'text' },
            { key:'state',           label:'Status',          type:'select', opts:[['draft','Draft'],['approved','Approved'],['in_progress','In Progress'],['completed','Completed']] },
          ]},
          { id:'notes', label:'Outcomes', fields:[
            { key:'key_competencies', label:'Key Competencies to Develop', type:'textarea', span:2 },
          ]},
        ],
      },
      'wfp.succession.plan': {
        icon:'fa-sitemap', title:'Succession Plan', color:'var(--amber)',
        tabs:[
          { id:'main', label:'General', fields:[
            { key:'title',          label:'Plan Title',           type:'text', req:true, span:2 },
            { key:'critical_role',  label:'Critical Position',    type:'text', req:true, span:2 },
            { key:'period',         label:'Planning Period',      type:'text', req:true },
            { key:'department_id',  label:'Department',           type:'dept' },
            { key:'role_criticality',label:'Role Criticality',   type:'select',
              opts:[['executive','Executive / C-Suite'],['critical','Critical Operational'],['hard_to_fill','Hard-to-Fill Technical'],['senior_mgmt','Senior Management']] },
            { key:'incumbent_id',   label:'Current Incumbent',    type:'employee' },
            { key:'expected_vacancy_date', label:'Expected Vacancy Date', type:'date' },
            { key:'state',          label:'Status',               type:'select', opts:[['draft','Draft'],['active','Active'],['under_review','Under Review'],['completed','Completed']] },
          ]},
          { id:'notes', label:'Development', fields:[
            { key:'competency_profile', label:'Competency Profile',  type:'textarea', span:2 },
            { key:'development_plan',   label:'Development Plan',    type:'textarea', span:2 },
          ]},
        ],
      },
      'wfp.budget.plan': {
        icon:'fa-coins', title:'Budget Plan', color:'var(--amber)',
        tabs:[
          { id:'main', label:'General', fields:[
            { key:'title',      label:'Budget Title', type:'text', req:true, span:2 },
            { key:'period',     label:'Fiscal Period',type:'text', req:true },
            { key:'department_id', label:'Department',type:'dept' },
            { key:'state',      label:'Status',       type:'select', opts:[['draft','Draft'],['submitted','Submitted'],['approved','Approved'],['active','Active'],['closed','Closed']] },
          ]},
          { id:'payroll', label:'Payroll & Benefits', fields:[
            { key:'payroll_budget',   label:'Payroll Budget (₦)',     type:'number' },
            { key:'payroll_actual',   label:'Payroll Actual (₦)',     type:'number' },
            { key:'benefits_budget',  label:'Benefits Budget (₦)',    type:'number' },
            { key:'benefits_actual',  label:'Benefits Actual (₦)',    type:'number' },
          ]},
          { id:'other', label:'Training & Overtime', fields:[
            { key:'training_budget',    label:'Training Budget (₦)',    type:'number' },
            { key:'training_actual',    label:'Training Actual (₦)',    type:'number' },
            { key:'overtime_budget',    label:'Overtime Budget (₦)',    type:'number' },
            { key:'overtime_actual',    label:'Overtime Actual (₦)',    type:'number' },
            { key:'recruitment_budget', label:'Recruitment Budget (₦)', type:'number' },
            { key:'recruitment_actual', label:'Recruitment Actual (₦)', type:'number' },
          ]},
        ],
      },
      'wfp.performance.monitor': {
        icon:'fa-chart-line', title:'Performance Report', color:'var(--teal)',
        tabs:[
          { id:'main', label:'General', fields:[
            { key:'title',         label:'Report Title',   type:'text', req:true, span:2 },
            { key:'period',        label:'Reporting Period',type:'text', req:true },
            { key:'department_id', label:'Department',     type:'dept' },
            { key:'report_date',   label:'Report Date',    type:'date' },
            { key:'total_headcount',  label:'Total Headcount', type:'number' },
            { key:'active_headcount', label:'Active Staff',    type:'number' },
            { key:'state',         label:'Status',         type:'select', opts:[['draft','Draft'],['submitted','Submitted'],['approved','Approved']] },
          ]},
          { id:'metrics', label:'Metrics', fields:[
            { key:'workforce_utilization', label:'Utilization (%)',     type:'decimal' },
            { key:'avg_output_score',      label:'Output Score (0-100)',type:'decimal' },
            { key:'efficiency_index',      label:'Efficiency Index (%)',type:'decimal' },
            { key:'overtime_hours_monthly',label:'Overtime Hours',      type:'decimal' },
            { key:'total_working_days',    label:'Working Days (Period)',type:'decimal' },
            { key:'total_absent_days',     label:'Absent Days (Period)',type:'decimal' },
            { key:'absenteeism_rate',      label:'Absenteeism Rate (%)',type:'decimal' },
            { key:'leavers_count',         label:'Leavers (Period)',    type:'number' },
            { key:'voluntary_leavers',     label:'Voluntary Leavers',  type:'number' },
            { key:'attrition_rate',        label:'Attrition Rate (%)', type:'decimal' },
          ]},
        ],
      },
      'wfp.risk.register': {
        icon:'fa-shield-halved', title:'Risk Register Entry', color:'var(--red)',
        tabs:[
          { id:'main', label:'General', fields:[
            { key:'risk_title',   label:'Risk Title',   type:'text', req:true, span:2 },
            { key:'risk_type',    label:'Risk Type',    type:'select',
              opts:[['retirement','Retirement Wave'],['turnover','High Turnover'],['skill_dep','Critical Skill Dependency'],['succession','Succession Gap'],['compliance','Legal/Compliance'],['productivity','Productivity Decline'],['demographic','Demographic Imbalance'],['budget','Budget/Cost Risk'],['other','Other']] },
            { key:'risk_level',   label:'Risk Level',   type:'select', opts:[['critical','Critical'],['high','High'],['medium','Medium'],['low','Low']] },
            { key:'period',       label:'Period / Year',type:'text', req:true },
            { key:'department_id',label:'Department',   type:'dept' },
            { key:'affected_roles',    label:'Affected Roles',     type:'text', span:2 },
            { key:'employees_at_risk', label:'Staff at Risk',      type:'number' },
            { key:'probability_pct',   label:'Probability (%)',    type:'decimal' },
            { key:'estimated_impact',  label:'Est. Financial Impact (₦)', type:'number' },
            { key:'state',        label:'Status',       type:'select', opts:[['open','Open'],['mitigating','Mitigating'],['resolved','Resolved'],['accepted','Accepted']] },
          ]},
          { id:'mitigation', label:'Mitigation', fields:[
            { key:'mitigation_status', label:'Mitigation Status', type:'select', opts:[['not_started','Not Started'],['in_progress','In Progress'],['completed','Completed']] },
            { key:'mitigation_deadline', label:'Mitigation Deadline', type:'date' },
            { key:'residual_risk_level', label:'Residual Risk Level', type:'select', opts:[['critical','Critical'],['high','High'],['medium','Medium'],['low','Low']] },
          ]},
        ],
      },
    };

    // ════════════════════════════════════════════════════
    // MODAL: OPEN CREATE
    // ════════════════════════════════════════════════════
    function openCreateModal(modelName) {
      const def = FORM_DEFS[modelName];
      if (!def && !modelName) {
        // Show model picker
        showModelPicker();
        return;
      }
      if (!def) { toast('No form defined for: '+modelName, 'warning'); return; }

      WFP.currentModel = modelName;
      WFP.currentRecordId = null;

      $('#modal-icon i').attr('class', 'fa '+def.icon);
      $('#modal-icon').css('background', `rgba(${hexToRgb(def.color)},0.15)`).css('color', def.color);
      $('#modal-title').text('Create ' + def.title);
      $('#modal-subtitle').text('Fill in the details to create a new record');
      $('#modal-save-msg').text('');

      $('#modal-form-body').html(buildForm(def, null));
      initTabPills();
      $('#modal-create').addClass('open');
    }

    function openEditModal(modelName, recordId) {
      const def = FORM_DEFS[modelName];
      if (!def) { toast('No form defined for: '+modelName, 'warning'); return; }

      WFP.currentModel = modelName;
      WFP.currentRecordId = recordId;

      // Find record in cached data
      const rec = findRecord(modelName, recordId);

      $('#modal-icon i').attr('class', 'fa '+def.icon);
      $('#modal-icon').css('background', `rgba(${hexToRgb(def.color)},0.15)`).css('color', def.color);
      $('#modal-title').text('Edit ' + def.title);
      $('#modal-subtitle').text('Update the record details below');
      $('#modal-save-msg').text('');

      $('#modal-form-body').html(buildForm(def, rec));
      initTabPills();
      $('#modal-create').addClass('open');
    }

    function showModelPicker() {
      const models = Object.entries(FORM_DEFS);
      $('#modal-icon i').attr('class', 'fa fa-plus');
      $('#modal-icon').css('background','var(--teal-glow)').css('color','var(--teal)');
      $('#modal-title').text('Create New Record');
      $('#modal-subtitle').text('Select the type of record to create');

      const html = `
        <p style="color:var(--text-2);font-size:13px;margin-bottom:16px">Choose what you want to create:</p>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          ${models.map(([key, def]) => `
            <div onclick="openCreateModal('${key}')" style="
              background:var(--navy-3);border:1px solid var(--border);border-radius:var(--radius-sm);
              padding:14px;cursor:pointer;transition:var(--transition);display:flex;align-items:center;gap:12px
            " onmouseover="this.style.borderColor='var(--teal)'" onmouseout="this.style.borderColor='var(--border)'">
              <div style="width:36px;height:36px;border-radius:8px;background:${def.color === 'var(--teal)' ? 'var(--teal-glow)' : 'rgba(245,166,35,0.15)'};
                          color:${def.color};display:flex;align-items:center;justify-content:center;font-size:15px;flex-shrink:0">
                <i class="fa ${def.icon}"></i>
              </div>
              <div>
                <div style="font-weight:700;font-size:13px;color:var(--text-1)">${def.title}</div>
                <div style="font-size:11px;color:var(--text-3)">${key.replace('wfp.','')}</div>
              </div>
            </div>
          `).join('')}
        </div>
      `;
      $('#modal-form-body').html(html);
      // Hide save btn when picking
      $('#modal-save-btn').hide();
      $('#modal-create').addClass('open');
    }

    function buildForm(def, rec) {
      // Ensure save btn visible
      $('#modal-save-btn').show();

      let html = '';
      if (def.tabs.length > 1) {
        html += '<div class="tab-pills">';
        def.tabs.forEach((tab, i) => {
          html += `<div class="tab-pill ${i===0?'active':''}" data-tab="${tab.id}">${tab.label}</div>`;
        });
        html += '</div>';
      }

      def.tabs.forEach((tab, i) => {
        html += `<div class="tab-panel ${i===0?'active':''}" id="tp-${tab.id}">`;
        html += `<div class="form-grid">`;
        tab.fields.forEach(f => {
          const val = rec ? (rec[f.key] !== undefined ? rec[f.key] : '') : '';
          const spanClass = f.span===2 ? 'span-2' : '';
          html += `<div class="form-group ${spanClass}">`;
          html += `<label class="form-label">${f.label}${f.req?'<span style="color:var(--red)"> *</span>':''}</label>`;

          if (f.type === 'select') {
            html += `<select class="form-control" name="${f.key}">`;
            f.opts.forEach(([v,l]) => html += `<option value="${v}" ${val===v?'selected':''}>${l}</option>`);
            html += `</select>`;
          } else if (f.type === 'textarea') {
            html += `<textarea class="form-control" name="${f.key}" rows="3">${val||''}</textarea>`;
          } else if (f.type === 'dept') {
            html += `<select class="form-control" name="${f.key}">`;
            html += `<option value="">– Select Department –</option>`;
            WFP.departments.forEach(d => html += `<option value="${d.id}" ${val==d.id?'selected':''}>${d.name}</option>`);
            html += `</select>`;
          } else if (f.type === 'employee') {
            html += `<select class="form-control" name="${f.key}">`;
            html += `<option value="">– Select Employee –</option>`;
            WFP.employees.forEach(e => html += `<option value="${e.id}" ${val==e.id?'selected':''}>${e.name}</option>`);
            html += `</select>`;
          } else if (f.type === 'date') {
            html += `<input type="date" class="form-control" name="${f.key}" value="${val||''}"/>`;
          } else if (f.type === 'number') {
            html += `<input type="number" class="form-control" name="${f.key}" value="${val||0}" step="1"/>`;
          } else if (f.type === 'decimal') {
            html += `<input type="number" class="form-control" name="${f.key}" value="${val||0}" step="0.01"/>`;
          } else {
            html += `<input type="text" class="form-control" name="${f.key}" value="${val||''}" ${f.req?'required':''}/>`;
          }
          html += `</div>`;
        });
        html += `</div></div>`;
      });
      return html;
    }

    function initTabPills() {
      $(document).off('click', '.tab-pill').on('click', '.tab-pill', function() {
        const tab = $(this).data('tab');
        $(this).closest('.tab-pills').find('.tab-pill').removeClass('active');
        $(this).addClass('active');
        $(this).closest('.modal-body').find('.tab-panel').removeClass('active');
        $(`#tp-${tab}`).addClass('active');
      });
    }

    // ════════════════════════════════════════════════════
    // SAVE RECORD
    // ════════════════════════════════════════════════════
    async function saveRecord() {
      const model = WFP.currentModel;
      const recordId = WFP.currentRecordId;
      if (!model) return;

      const values = {};
      $('#modal-form-body .form-control').each(function() {
        const name = $(this).attr('name');
        if (name) values[name] = $(this).val() || null;
      });

      $('#modal-save-btn').prop('disabled', true).html('<i class="fa fa-spinner fa-spin"></i> Saving…');
      $('#modal-save-msg').text('');

      try {
        const result = await rpc('/pms/api/wfp/save', { model, values, record_id: recordId });
        if (result.error) throw new Error(result.error);
        toast(result.message || 'Saved successfully!', 'success');
        closeModal('modal-create');
        loadData(true); // Refresh
      } catch(e) {
        toast('Save failed: ' + e.message, 'error');
        $('#modal-save-msg').text(e.message);
      } finally {
        $('#modal-save-btn').prop('disabled', false).html('<i class="fa fa-save"></i> Save Record');
      }
    }

    // ════════════════════════════════════════════════════
    // DELETE
    // ════════════════════════════════════════════════════
    function confirmDelete(model, id, name) {
      $('#confirm-msg').text(`Delete "${name}"? This action cannot be undone.`);
      $('#confirm-delete-btn').off('click').on('click', async function() {
        try {
          const result = await rpc('/pms/api/wfp/delete', { model, record_id: id });
          if (result.error) throw new Error(result.error);
          toast('Record deleted.', 'success');
          closeModal('modal-confirm');
          loadData(true);
        } catch(e) {
          toast('Delete failed: '+e.message, 'error');
        }
      });
      $('#modal-confirm').addClass('open');
    }

    // ════ SWITCH to EDIT ════
    function switchToEdit() {
      if (WFP.viewModel && WFP.viewRecordId) {
        closeModal('modal-view');
        openEditModal(WFP.viewModel, WFP.viewRecordId);
      }
    }

    // ════════════════════════════════════════════════════
    // HELPER FUNCTIONS
    // ════════════════════════════════════════════════════
    function renderKPIGrid(selector, kpis) {
      $(selector).html(kpis.map(k => `
        <div class="kpi-card ${k.cls||''}">
          <div class="kpi-icon"><i class="fa ${k.icon}"></i></div>
          <div class="kpi-value">${k.value}</div>
          <div class="kpi-label">${k.label}</div>
          ${k.delta ? `<div class="kpi-delta ${k.deltaClass||''}">${k.delta}</div>` : ''}
        </div>
      `).join(''));
    }

    function barItem(label, val, display, max, cls='') {
      const pct = max ? Math.min(100, Math.round((parseFloat(val)||0)/parseFloat(max)*100)) : 0;
      return `
        <div class="bar-item">
          <div class="bar-meta">
            <span class="bar-label">${label}</span>
            <span class="bar-val">${display||fmt(val)}</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill ${cls}" style="width:${pct}%"></div>
          </div>
        </div>
      `;
    }

    function budgetItem(name, budget, actual) {
      const pct = budget ? Math.min(Math.round((actual/budget)*100), 100) : 0;
      const cls = pct > 100 ? 'over' : pct > 80 ? 'warn' : 'good';
      const overrun = actual > budget;
      return `
        <div class="budget-item">
          <div class="budget-meta">
            <span class="budget-name">${name}</span>
            <span class="budget-amounts">
              <span style="color:var(--text-3)">${fmtMoney(budget)}</span>
              &nbsp;·&nbsp;
              <span class="actual" style="color:${overrun?'var(--red)':'var(--amber)'}">${fmtMoney(actual)}</span>
              &nbsp;<span style="font-size:10px;color:var(--text-3)">(${pct}%)</span>
            </span>
          </div>
          <div class="budget-track">
            <div class="budget-bar ${cls}" style="width:${pct}%"></div>
          </div>
        </div>
      `;
    }

    function svgDonut(pct, color1, color2, size=80) {
      const r = (size/2)-8; const c = size/2;
      const circ = 2*Math.PI*r;
      const offset1 = circ * (1 - pct/100);
      const offset2 = circ * (pct/100);
      return `
        <div class="donut" style="width:${size}px;height:${size}px">
          <div class="donut-center">
            <div class="dc-val">${fmt(pct,0)}%</div>
            <div class="dc-lbl">Male</div>
          </div>
          <svg width="${size}" height="${size}" class="progress-ring">
            <circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="10"/>
            <circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${color1}" stroke-width="10"
                    stroke-dasharray="${circ}" stroke-dashoffset="${offset1}" stroke-linecap="round"/>
            <circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${color2}" stroke-width="10"
                    stroke-dasharray="${circ}" stroke-dashoffset="${offset2}" stroke-linecap="round"
                    transform="rotate(${pct*3.6} ${c} ${c})"/>
          </svg>
        </div>`;
    }

    function avg(arr, key) {
      if (!arr || !arr.length) return 0;
      const vals = arr.map(r => parseFloat(r[key]||0)).filter(v=>!isNaN(v));
      if (!vals.length) return 0;
      return Math.round(vals.reduce((a,b)=>a+b,0)/vals.length * 10) / 10;
    }

    function sum(arr, key) {
      if (!arr || !arr.length) return 0;
      return arr.reduce((a,r) => a + (parseFloat(r[key]||0)||0), 0);
    }

    function findRecord(model, id) {
      const map = {
        'wfp.performance.monitor': 'performance',
        'wfp.budget.plan': 'budget',
        'wfp.risk.register': 'risk',
        'wfp.gap.analysis': 'gap',
        'wfp.demand.forecast': 'demand',
        'wfp.recruitment.plan': 'recruitment',
        'wfp.supply.analysis': 'supply',
        'wfp.succession.plan': 'succession',
      };
      const key = map[model];
      if (!key || !WFP.data || !WFP.data[key]) return null;
      return WFP.data[key].find(r => r.id === id) || null;
    }

    function hexToRgb(cssVar) {
      // For our color vars, return RGB components
      const map = {
        'var(--teal)':     '0,201,167',
        'var(--amber)':    '245,166,35',
        'var(--red)':      '232,84,84',
        'var(--blue-acc)': '79,195,247',
      };
      return map[cssVar] || '0,201,167';
    }

    function exportCSV() {
      const rows = [['Type','Reference','Department','Period','Status','Created By','Date']];
      $('#analytics-all-table tbody tr:visible').each(function() {
        const cells = $(this).find('td').toArray().map(td => $(td).text().trim());
        rows.push(cells.slice(0,7));
      });
      const csv = rows.map(r => r.map(c => `"${(c||'').replace(/"/g,'""')}"`).join(',')).join('\n');
      const a = $('<a>').attr({ href:'data:text/csv;charset=utf-8,'+encodeURIComponent(csv), download:'workforce_analytics.csv' });
      $('body').append(a); a[0].click(); a.remove();
    }

    // Close modals on backdrop click
    $(document).on('click', '.modal-backdrop', function(e) {
      if (e.target === this) $(this).removeClass('open');
    });

    // ════════════════════════════════════════════════════
    // INIT
    // ════════════════════════════════════════════════════
    $(document).ready(function() {
      loadData();
    });