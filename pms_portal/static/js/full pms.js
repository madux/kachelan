/* ══════════════════════════════════════════════════════════
   PMS PORTAL — Main Application Script
══════════════════════════════════════════════════════════ */

// ── State ──────────────────────────────────────────────────

const App = {
  user: { name: '', employee_id: null },
  currentId: null,
  appraisal: null,    // current full appraisal data
  appraisals: [],
  lineCounter: 0,
  managerReturnId: null,
};

// ── Read injected user data ────────────────────────────────
(function(){
  // Try meta tag first (injected by Odoo controller)
  try {
    const m = document.querySelector('meta[name="pms-user-data"]');
    if (m && m.getAttribute('content')) {
      const d = JSON.parse(m.getAttribute('content'));
      App.user.name        = d.user_name    || '';
      App.user.employee_id = d.employee_id  || null;
    }
  } catch(e) { console.warn('PMS: Could not parse pms-user-data meta tag', e); }
})();

// ── Constants ──────────────────────────────────────────────
const UOM_OPTIONS = [
  {v:'',l:'-- Select --'},{v:'Desc',l:'Description'},{v:'Naira',l:'Naira'},
  {v:'Number',l:'Number(s)'},{v:'Percentage',l:'Percentage(s)'},
  {v:'Day',l:'Day(s)'},{v:'Week',l:'Week(s)'},{v:'Month',l:'Month(s)'},{v:'Others',l:'Others'},
];
const ACCEPTANCE_OPTIONS = [
  {v:'Accepted',l:'Accepted'},{v:'Revised',l:'Revised'},{v:'Dropped',l:'Dropped'},
];
const PROGRESS_OPTIONS = [
  {v:'',l:'-- Select --'},{v:'poor_progress',l:'Poor Progress'},
  {v:'good_progress',l:'Good Progress'},{v:'average_progress',l:'Average Progress'},
];
const CURRENT_ASSESS_OPTIONS = [
  {v:'none',l:'-- Select --'},{v:'Ordinary',l:'Ordinary'},{v:'Diligent',l:'Diligent'},
  {v:'Fantastic',l:'Fantastic'},{v:'Superb',l:'Superb'},
];
const POTENTIAL_ASSESS_OPTIONS = [
  {v:'none',l:'-- Select --'},{v:'Low Potential',l:'Low Potential'},
  {v:'Medium Potential',l:'Medium Potential'},{v:'High Potential',l:'High Potential'},
  {v:'Ready to go',l:'Ready to go'},
];

// ── Helpers ────────────────────────────────────────────────
const esc = s => String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

function optHtml(opts, selected){
  return opts.map(o=>`<option value="${o.v}" ${o.v===selected?'selected':''}>${o.l}</option>`).join('');
}

function stateBadge(state){
  const map = {
    goal_setting_draft:['bg-yellow','Goal Setting'],
    gs_fa:['bg-blue','Pending FA Approval'],
    hyr_draft:['bg-blue','Mid Year Review'],
    hyr_admin_rating:['bg-purple','HYR Admin'],
    hyr_functional_rating:['bg-purple','HYR Functional'],
    draft:['bg-yellow','Full Year Review'],
    admin_rating:['bg-blue','AA Rating'],
    functional_rating:['bg-blue','FA Rating'],
    reviewer_rating:['bg-purple','Reviewer'],
    wating_approval:['bg-yellow','HR Approval'],
    done:['bg-green','Completed'],
    signed:['bg-green','Signed Off'],
    withdraw:['bg-red','Withdrawn'],
  };
  const [cls,lbl] = map[state]||['bg-gray',state||'Unknown'];
  return `<span class="badge ${cls}"><span class="bdot"></span>${lbl}</span>`;
}

function typeLabel(t){ return {gs:'Goal Setting',hyr:'Mid Year Review',fyr:'Annual Review'}[t]||t||'–'; }

// ── Toast ──────────────────────────────────────────────────
function toast(msg, type='info'){
  const icon = {success:'fa-check-circle',error:'fa-exclamation-circle',info:'fa-info-circle'}[type]||'fa-info-circle';
  const el = $(`<div class="toast toast-${type}"><i class="fas ${icon}"></i><span>${msg}</span>
    <button class="toast-dismiss">&times;</button></div>`);
  $('#toast-wrap').append(el);
  el.find('.toast-dismiss').on('click',()=>el.remove());
  setTimeout(()=>el.fadeOut(350,()=>el.remove()),4500);
}

// ── RPC ───────────────────────────────────────────────────
function rpc(url, params){
  params = params || {};
  return $.ajax({
    url: url,
    type: 'POST',
    contentType: 'application/json',
    data: JSON.stringify({jsonrpc:'2.0', method:'call', id:Date.now(), params: params})
  }).then(function(r){
    if(r.error){
      var msg = (r.error.data && r.error.data.message) ? r.error.data.message : (r.error.message || 'Unknown error');
      return $.Deferred().reject(msg).promise();
    }
    return r.result;
  });
}

// ── Navigation ────────────────────────────────────────────
function showPage(key){
  const titles={dashboard:'Dashboard',appraisals:'My Appraisals',detail:'Appraisal Detail','pending-approvals':'Pending Actions',reporting:'Reporting'};
  $('.page').removeClass('active');
  $('.nav-item').removeClass('active');
  $(`#page-${key}`).addClass('active');
  $(`.nav-item[data-page="${key}"]`).addClass('active');
  $('#topbar-title').text(titles[key]||'PMS Portal');
}

// ── Load appraisals ───────────────────────────────────────
function loadAppraisals(cb){
  rpc('/pms/api/appraisals').then(r=>{
    if(r && r.error){
      toast('Error: '+r.error,'error');
      // Still call cb with empty array so UI updates
      App.appraisals = [];
      if(cb) cb([]);
      return;
    }
    App.appraisals = (r && r.appraisals) ? r.appraisals : [];
    if(cb) cb(App.appraisals);
  }).fail(function(e){
    console.error('PMS API error:', e);
    const msg = (typeof e === 'string') ? e : (e.responseJSON?.error?.data?.message || 'Could not connect to server. Check you are logged in.');
    toast(msg,'error');
    $('#st-total,#st-gs,#st-hyr,#st-done').text('0');
    $('#dash-table').html('<div class="empty-state"><i class="fas fa-exclamation-triangle"></i><p>Failed to load appraisals. Please refresh the page.</p></div>');
    if(cb) cb([]);
  });
}

// ── Render appraisals table ────────────────────────────────
function renderAppraisalsTable(records, cid){
  const $c = $(cid);
  if(!records.length){ $c.html('<div class="empty-state"><i class="fas fa-inbox"></i><p>No appraisal records found.</p></div>'); return; }
  const rows = records.map(r=>`
    <tr>
      <td><button class="btn btn-secondary btn-sm open-appraisal" data-id="${r.id}" style="text-align:left;min-width:180px">${esc(r.name)}</button></td>
      <td>${typeLabel(r.type_of_pms)}</td>
      <td>${stateBadge(r.state)}</td>
      <td>${r.submitted_date||'–'}</td>
      <td><button class="btn btn-primary btn-sm open-appraisal" data-id="${r.id}"><i class="fas fa-eye"></i> Open</button></td>
    </tr>`).join('');
  $c.html(`<table><thead><tr><th>Appraisal</th><th>Type</th><th>Status</th><th>Submitted</th><th></th></tr></thead><tbody>${rows}</tbody></table>`);
}

// ── Dashboard ─────────────────────────────────────────────
function loadDashboard(){
  // Show 0 placeholders immediately while loading
  $('#st-total,#st-gs,#st-hyr,#st-done').text('…');
  loadAppraisals(recs=>{
    $('#st-total').text(recs.length);
    $('#st-gs').text(recs.filter(r=>r.type_of_pms==='gs').length);
    $('#st-hyr').text(recs.filter(r=>r.type_of_pms==='hyr').length);
    $('#st-done').text(recs.filter(r=>['done','signed'].includes(r.state)).length);
    renderAppraisalsTable(recs.slice(0,5),'#dash-table');
  });
}

// ════════════════════════════════════════════════════════════
//  OPEN APPRAISAL DETAIL
// ════════════════════════════════════════════════════════════
function openAppraisal(id){
  App.currentId = id;
  showPage('detail');
  // Reset all sections
  ['#sec-goal-settings','#sec-hyr','#sec-kra','#sec-fc','#sec-lc','#sec-training','#sec-current-assess','#sec-potential-assess'].forEach(s=>$(s).hide());
  $('#section-nav').hide().empty();
  $('#detail-header').html('<div class="loader-wrap"><div class="loader"></div></div>');

  rpc(`/pms/api/appraisal/${id}`).then(r=>{
    if(r.error){ toast(r.error,'error'); return; }
    App.appraisal = r;
    renderHeader(r);
    renderSections(r);
  }).fail(e=>toast('Failed to load: '+e,'error'));
}

// ── Stage bar ──────────────────────────────────────────────
function renderHeader(r){
  const stages=[
    {key:'goal_setting_draft',lbl:'Goal Setting'},{key:'gs_fa',lbl:'FA Approval'},
    {key:'hyr_draft',lbl:'Mid Year'},{key:'hyr_functional_rating',lbl:'HYR FA'},
    {key:'draft',lbl:'Full Year'},{key:'admin_rating',lbl:'AA Rating'},
    {key:'functional_rating',lbl:'FA Rating'},{key:'reviewer_rating',lbl:'Reviewer'},
    {key:'done',lbl:'Completed'},
  ];
  const order = stages.map(s=>s.key);
  const ci = order.indexOf(r.state);
  const stageHtml = stages.map((s,i)=>{
    const cls = i<ci?'done':(i===ci?'active':'');
    return `<div class="stage ${cls}">${i<ci?'<i class="fas fa-check"></i> ':''} ${s.lbl}</div>`;
  }).join('');
  $('#stage-bar').html(stageHtml);

  $('#detail-header').html(`
    <div class="card-header">
      <div><h3>${esc(r.name)}</h3><div class="card-sub">${typeLabel(r.type_of_pms)} &nbsp;·&nbsp; ${stateBadge(r.state)}</div></div>
    </div>
    <div class="info-grid">
      <div class="info-item"><label>Employee</label><span>${esc(r.employee_name||'–')}</span></div>
      <div class="info-item"><label>Job Title</label><span>${esc(r.job_title||'–')}</span></div>
      <div class="info-item"><label>Department</label><span>${esc(r.department||'–')}</span></div>
      <div class="info-item"><label>Submitted</label><span>${r.submitted_date||'Not yet submitted'}</span></div>
    </div>
  `);
}

// ── Decide which sections to show based on state/role ─────
function renderSections(r){
  const st = r.state;
  const isEmp = r.is_employee;
  const isFA = r.is_fa;
  const isAA = r.is_aa;
  const isRev = r.is_reviewer;
  const isManager = isFA || isAA;

  // Section nav shortcuts
  const navItems = [];

  // ── GOAL SETTINGS ──
  if(['goal_setting_draft','gs_fa'].includes(st)){
    $('#sec-goal-settings').show();
    renderGoalSettings(r);
    navItems.push({id:'sec-goal-settings',lbl:'Goal Settings'});
  }

  // ── MID YEAR (HYR) ──
  if(['hyr_draft','hyr_admin_rating','hyr_functional_rating'].includes(st)){
    $('#sec-hyr').show();
    renderHYR(r);
    navItems.push({id:'sec-hyr',lbl:'Mid Year Review'});
  }

  // ── FULL YEAR REVIEW ──
  if(['draft','admin_rating','functional_rating','reviewer_rating','wating_approval','done','signed'].includes(st)){
    $('#sec-kra').show(); renderKRA(r);
    $('#sec-fc').show();  renderFC(r);
    $('#sec-lc').show();  renderLC(r);
    $('#sec-training').show(); renderTraining(r);
    $('#sec-current-assess').show(); renderCurrentAssess(r);
    $('#sec-potential-assess').show(); renderPotentialAssess(r);
    navItems.push(
      {id:'sec-kra',lbl:'KRA'},{id:'sec-fc',lbl:'Functional Comp.'},
      {id:'sec-lc',lbl:'Leadership Comp.'},{id:'sec-training',lbl:'Training'},
      {id:'sec-current-assess',lbl:'Current Assess.'},{id:'sec-potential-assess',lbl:'Potential Assess.'}
    );
  }

  // Section nav
  if(navItems.length>1){
    const navHtml = navItems.map(n=>`<button class="snav-btn" data-target="${n.id}">${n.lbl}</button>`).join('');
    $('#section-nav').html(navHtml).show();
  }
}

// ════════════════════════════════════════════════════════════
//  GOAL SETTINGS
// ════════════════════════════════════════════════════════════
function buildGoalRow(line, editable){
  const rid = line.id?`ex-${line.id}`:`nw-${++App.lineCounter}`;
  const dis = editable?'':'readonly';
  const selId = `uom-${rid}`;
  return `
    <tr data-row="${rid}" data-lid="${line.id||''}">
      <td><input type="text" class="kra-input" value="${esc(line.name||'')}" ${dis} placeholder="KRA description…"/></td>
      <td><input type="number" class="wt-input" value="${line.weightage||0}" min="0" max="20" ${dis}/></td>
      <td><select class="uom-sel" id="${selId}" ${editable?'':'disabled'}>${optHtml(UOM_OPTIONS,line.pms_uom||'')}</select></td>
      <td><input type="text" class="tgt-input" value="${esc(line.target||'')}" ${dis} placeholder="e.g. 90%"/></td>
      <td>${editable?`<button class="row-del" title="Remove"><i class="fas fa-trash-alt"></i></button>`:''}</td>
    </tr>`;
}

function renderGoalSettings(r){
  const editable = r.state==='goal_setting_draft' && r.is_employee;
  const $body = $('#goal-body').empty();
  App.lineCounter=0;
  (r.goal_lines||[]).forEach(l=>$body.append(buildGoalRow(l,editable)));
  initSelect2('#goal-body .uom-sel');
  updateWBar();

  const $bg = $('#goal-btn-group').empty();
  if(editable){
    $('#goal-add-line').show();
    $bg.append(`
      <button class="btn btn-secondary" id="save-goals-btn"><i class="fas fa-save"></i> Save</button>
      <button class="btn btn-primary" id="submit-gs-btn"><i class="fas fa-paper-plane"></i> Submit Goal Setting to Manager</button>
    `);
  } else if(r.state==='gs_fa'){
    $('#goal-add-line').hide();
    disableGoalTable();
    if(r.is_fa||r.is_aa){
      $bg.append(`
        <button class="btn btn-success" id="approve-gs-btn"><i class="fas fa-check"></i> Approve for Mid Year Review</button>
        <button class="btn btn-warning" id="return-gs-btn"><i class="fas fa-undo"></i> Return to Employee</button>
      `);
    } else {
      $bg.html(`<div class="notice" style="flex:1"><i class="fas fa-clock"></i> Submitted. Awaiting Manager Approval.</div>`);
    }
  } else {
    $('#goal-add-line').hide();
    disableGoalTable();
    $bg.html(`<div class="notice" style="flex:1"><i class="fas fa-lock"></i> Goal settings are locked at this stage.</div>`);
  }
}

function disableGoalTable(){
  $('#goal-table input').prop('readonly',true);
  $('#goal-table select').prop('disabled',true);
}

function updateWBar(){
  let t=0;
  $('#goal-body .wt-input').each(function(){ t+=parseFloat($(this).val())||0; });
  const pct=Math.min(t,100);
  $('#wbar').css('width',pct+'%').toggleClass('over',t>100);
  $('#wbar-lbl').text(`${t} / 100`).css('color',t>100?'var(--danger)':'');
}

function collectGoalLines(){
  const lines=[];
  $('#goal-body tr').each(function(){
    const $r=$(this);
    lines.push({
      id:$r.data('lid')?parseInt($r.data('lid')):null,
      name:$r.find('.kra-input').val().trim(),
      weightage:parseFloat($r.find('.wt-input').val())||0,
      pms_uom:$r.find('.uom-sel').val(),
      target:$r.find('.tgt-input').val().trim(),
    });
  });
  return lines;
}

function validateGoalLines(lines){
  if(!lines.length){ toast('Add at least one Goal Setting line.','error'); return false; }
  for(const l of lines){
    if(!l.name){ toast('KRA description is required for all rows.','error'); return false; }
    if(l.weightage<=0){ toast('Weightage must be greater than 0.','error'); return false; }
    if(l.weightage>20){ toast('Individual weightage cannot exceed 20.','error'); return false; }
  }
  const tot=lines.reduce((s,l)=>s+l.weightage,0);
  if(tot>100){ toast(`Total weightage (${tot}) cannot exceed 100.`,'error'); return false; }
  return true;
}

// ════════════════════════════════════════════════════════════
//  MID YEAR REVIEW (HYR)
// ════════════════════════════════════════════════════════════
function renderHYR(r){
  const st = r.state;
  const isManager = r.is_fa||r.is_aa;
  const editable = isManager && ['hyr_draft','hyr_admin_rating','hyr_functional_rating'].includes(st);

  const $body = $('#hyr-body').empty();
  let totWt=0, totRw=0;

  (r.hyr_lines||[]).forEach(l=>{
    totWt += l.weightage||0;
    totRw += l.revise_weightage||0;
    const selId = `hyr-prog-${l.id}`;
    const accId = `hyr-acc-${l.id}`;

    $body.append(`
      <tr data-lid="${l.id}">
        <td><span style="font-size:.83rem">${esc(l.name)}</span></td>
        <td>${l.weightage||0}</td>
        <td>${esc(l.target||'')}</td>
        <td><input type="number" class="hyr-rw" value="${l.revise_weightage||0}" min="0" max="20" style="width:65px" ${editable?'':'readonly'}/></td>
        <td>${esc(l.pms_uom||'')}</td>
        <td><input type="text" class="hyr-rt" value="${esc(l.revise_target||'')}" ${editable?'':'readonly'} style="width:80px"/></td>
        <td>
          ${editable?
            `<select class="hyr-acc-sel" id="${accId}">${optHtml(ACCEPTANCE_OPTIONS,l.acceptance_status||'Accepted')}</select>`
            :`<span>${esc(l.acceptance_status||'')}</span>`}
        </td>
        <td>
          ${editable?
            `<select class="hyr-prog-sel" id="${selId}">${optHtml(PROGRESS_OPTIONS, r.is_fa?l.hyr_fa_rating:l.hyr_aa_rating)}</select>`
            :`<span>${progressLabel(r.is_fa?l.hyr_fa_rating:l.hyr_aa_rating)}</span>`}
        </td>
        <td><textarea class="hyr-comment" style="width:100%;min-height:34px" ${editable?'':'readonly'}>${esc(l.fa_comment||'')}</textarea></td>
      </tr>`);
  });

  $('#hyr-tot-wt').text(totWt);
  $('#hyr-tot-rw').text(totRw);

  if(editable){
    initSelect2('#hyr-body .hyr-prog-sel');
    initSelect2('#hyr-body .hyr-acc-sel');
  }

  const $bg = $('#hyr-btn-group').empty();

  if(editable){
    $bg.append(`<button class="btn btn-secondary" id="save-hyr-btn"><i class="fas fa-save"></i> Save Mid Year Lines</button>`);
  }
  // Employee can submit HYR if in hyr_draft
  if(r.is_employee && st==='hyr_draft'){
    $bg.append(`<button class="btn btn-primary" id="submit-hyr-btn"><i class="fas fa-paper-plane"></i> Submit for Mid Year Review</button>`);
  }
  // Manager submits HYR functional rating
  if((r.is_fa||r.is_aa) && st==='hyr_functional_rating'){
    $bg.append(`<button class="btn btn-success" id="submit-hyr-mgr-btn"><i class="fas fa-check-double"></i> Submit Mid Year Review</button>`);
  }
  if(!$bg.children().length){
    const msg = st==='hyr_draft'?'Mid Year Review is open for manager review.':'Mid Year Review is locked at this stage.';
    $bg.html(`<div class="notice" style="flex:1"><i class="fas fa-info-circle"></i> ${msg}</div>`);
  }
}

function collectHyrLines(){
  const lines=[];
  $('#hyr-body tr').each(function(){
    const $r=$(this); const lid=$r.data('lid');
    lines.push({
      id:parseInt(lid),
      revise_weightage:parseFloat($r.find('.hyr-rw').val())||0,
      revise_target:$r.find('.hyr-rt').val().trim(),
      acceptance_status:$r.find('.hyr-acc-sel').length?$r.find('.hyr-acc-sel').val():null,
      hyr_fa_rating:$r.find('.hyr-prog-sel').length?$r.find('.hyr-prog-sel').val():null,
      hyr_aa_rating:$r.find('.hyr-prog-sel').length?$r.find('.hyr-prog-sel').val():null,
      fa_comment:$r.find('.hyr-comment').val().trim(),
    });
  });
  return lines;
}

function progressLabel(v){
  return {poor_progress:'Poor Progress',good_progress:'Good Progress',average_progress:'Average Progress'}[v]||v||'–';
}

// ════════════════════════════════════════════════════════════
//  KRA FULL YEAR SECTION
// ════════════════════════════════════════════════════════════
function renderKRA(r){
  const st=r.state;
  const isEmp=r.is_employee;
  const isAA=r.is_aa;
  const isFA=r.is_fa;
  const isRev=r.is_reviewer;

  // Determine which columns to show
  const showSelf = true;
  const showAA   = r.has_admin_supervisor;
  const showFA   = true;
  const showRev  = ['reviewer_rating','wating_approval','done','signed'].includes(st);

  const selfEdit = isEmp && st==='draft';
  const aaEdit   = isAA  && st==='admin_rating';
  const faEdit   = isFA  && st==='functional_rating';
  const revEdit  = isRev && st==='reviewer_rating';

  // Build header
  let thHtml = `<th style="width:30%">KRA</th><th>FA(Mid Year) Review</th><th>Weightage</th>`;
  if(showSelf) thHtml += `<th>Self Rating</th>`;
  if(showAA)   thHtml += `<th>AA Rating</th>`;
  if(showFA)   thHtml += `<th>FA Rating</th>`;
  if(showRev)  thHtml += `<th>Reviewer Ratings</th>`;
  $('#kra-thead-row').html(thHtml);

  let totWt=0,totSelf=0,totAA=0,totFA=0,totRev=0;
  const $body = $('#kra-body').empty();

  (r.kra_lines||[]).forEach(l=>{
    totWt += l.weightage||0;
    totSelf += l.self_rating||0;
    totAA += l.administrative_supervisor_rating||0;
    totFA += l.functional_supervisor_rating||0;
    totRev += l.reviewer_rating||0;

    let row = `<tr data-lid="${l.id}">
      <td>${esc(l.name)}</td>
      <td>${progressLabel(l.hyr_fa_rating)}</td>
      <td>${l.weightage||0}</td>`;
    if(showSelf) row += `<td>${selfEdit
      ?`<input type="number" class="rating-input kra-self" value="${l.self_rating||0}" min="1" max="4"/>`
      :`${l.self_rating||0}`}</td>`;
    if(showAA) row += `<td>${aaEdit
      ?`<input type="number" class="rating-input kra-aa" value="${l.administrative_supervisor_rating||0}" min="1" max="4"/>`
      :`${l.administrative_supervisor_rating||0}`}</td>`;
    if(showFA) row += `<td>${faEdit
      ?`<input type="number" class="rating-input kra-fa" value="${l.functional_supervisor_rating||0}" min="1" max="4"/>`
      :`${l.functional_supervisor_rating||0}`}</td>`;
    if(showRev) row += `<td>${revEdit
      ?`<input type="number" class="rating-input kra-rev" value="${l.reviewer_rating||0}" min="1" max="4"/>`
      :`${l.reviewer_rating||0}`}</td>`;
    row += '</tr>';
    $body.append(row);
  });

  // Footer totals
  let tfHtml = `<td></td><td></td><td>${totWt}</td>`;
  if(showSelf) tfHtml += `<td>${totSelf}</td>`;
  if(showAA)   tfHtml += `<td>${totAA}</td>`;
  if(showFA)   tfHtml += `<td>${totFA}</td>`;
  if(showRev)  tfHtml += `<td>${totRev}</td>`;
  $('#kra-tfoot-row').html(tfHtml);

  // Buttons
  const $bg = $('#kra-btn-group').empty();
  if(selfEdit){
    $bg.append(`
      <button class="btn btn-secondary" id="save-kra-self"><i class="fas fa-save"></i> Save Self Rating</button>
      <button class="btn btn-primary"   id="submit-fyr-btn"><i class="fas fa-paper-plane"></i> Submit Full Year Review</button>
    `);
  } else if(aaEdit){
    $bg.append(`
      <button class="btn btn-secondary" id="save-ratings-kra-aa"><i class="fas fa-save"></i> Save AA Rating</button>
      <button class="btn btn-success"   id="submit-aa-btn"><i class="fas fa-check"></i> Submit AA Rating</button>
    `);
  } else if(faEdit){
    $bg.append(`
      <button class="btn btn-secondary" id="save-ratings-kra-fa"><i class="fas fa-save"></i> Save FA Rating</button>
      <button class="btn btn-success"   id="submit-fa-btn"><i class="fas fa-check"></i> Submit FA Rating</button>
    `);
  } else if(revEdit){
    $bg.append(`
      <button class="btn btn-secondary" id="save-ratings-kra-rev"><i class="fas fa-save"></i> Save Reviewer Rating</button>
      <button class="btn btn-success"   id="submit-rev-btn"><i class="fas fa-check"></i> Submit Reviewer Rating</button>
    `);
  }
}

// ════════════════════════════════════════════════════════════
//  SHARED COMPETENCY SECTION RENDERER (FC / LC)
// ════════════════════════════════════════════════════════════
function renderCompetencySection(r, lines, tableId, theadId, tbodyId, tfootId, sectionKey){
  const st=r.state;
  const isAA=r.is_aa; const isFA=r.is_fa; const isRev=r.is_reviewer;
  const showAA  = r.has_admin_supervisor;
  const showRev = ['reviewer_rating','wating_approval','done','signed'].includes(st);
  const aaEdit  = isAA && st==='admin_rating';
  const faEdit  = isFA && st==='functional_rating';
  const revEdit = isRev && st==='reviewer_rating';

  let thHtml = `<th style="width:38%">Description</th><th>Weightage</th>`;
  if(showAA)  thHtml += `<th>AA Rating</th>`;
  thHtml += `<th>FA Rating</th>`;
  if(showRev) thHtml += `<th>Reviewer Ratings</th>`;
  thHtml += `<th>Section Scale</th><th>Weighted (%) Score</th>`;
  $(theadId).html(thHtml);

  const $body=$(tbodyId).empty();
  let totAA=0,totFA=0,totRev=0,totWScore=0;

  lines.forEach(l=>{
    totAA+=l.administrative_supervisor_rating||0;
    totFA+=l.functional_supervisor_rating||0;
    totRev+=l.reviewer_rating||0;
    totWScore+=l.weighted_score||0;

    let row=`<tr data-lid="${l.id}"><td>${esc(l.name)}</td><td>${l.weightage||0}</td>`;
    if(showAA) row+=`<td>${aaEdit?`<input type="number" class="rating-input comp-aa" value="${l.administrative_supervisor_rating||0}" min="1" max="5"/>`:`${l.administrative_supervisor_rating||0}`}</td>`;
    row+=`<td>${faEdit?`<input type="number" class="rating-input comp-fa" value="${l.functional_supervisor_rating||0}" min="1" max="5"/>`:`${l.functional_supervisor_rating||0}`}</td>`;
    if(showRev) row+=`<td>${revEdit?`<input type="number" class="rating-input comp-rev" value="${l.reviewer_rating||0}" min="1" max="5"/>`:`${l.reviewer_rating||0}`}</td>`;
    row+=`<td>${l.section_avg_scale||5}</td><td>${(l.weighted_score||0).toFixed(2)}</td></tr>`;
    $body.append(row);
  });

  let tfHtml=`<td></td><td></td>`;
  if(showAA)  tfHtml+=`<td>${totAA}</td>`;
  tfHtml+=`<td>${totFA}</td>`;
  if(showRev) tfHtml+=`<td>${totRev}</td>`;
  tfHtml+=`<td></td><td>${totWScore.toFixed(2)}</td>`;
  $(tfootId).html(tfHtml);
}

function renderFC(r){ renderCompetencySection(r,r.fc_lines,'#fc-table','#fc-thead-row','#fc-body','#fc-tfoot-row','fc'); setupCompButtons(r,'fc','#fc-btn-group'); }
function renderLC(r){ renderCompetencySection(r,r.lc_lines,'#lc-table','#lc-thead-row','#lc-body','#lc-tfoot-row','lc'); setupCompButtons(r,'lc','#lc-btn-group'); }

function setupCompButtons(r, sec, groupId){
  const st=r.state;
  const $bg=$(groupId).empty();
  if(r.is_aa && st==='admin_rating'){
    $bg.append(`<button class="btn btn-secondary save-comp-btn" data-sec="${sec}"><i class="fas fa-save"></i> Save AA Rating</button>`);
  } else if(r.is_fa && st==='functional_rating'){
    $bg.append(`<button class="btn btn-secondary save-comp-btn" data-sec="${sec}"><i class="fas fa-save"></i> Save FA Rating</button>`);
  } else if(r.is_reviewer && st==='reviewer_rating'){
    $bg.append(`<button class="btn btn-secondary save-comp-btn" data-sec="${sec}"><i class="fas fa-save"></i> Save Reviewer Rating</button>`);
  }
}

// ════════════════════════════════════════════════════════════
//  TRAINING
// ════════════════════════════════════════════════════════════
function renderTraining(r){
  const st=r.state;
  const canEdit = (r.is_fa||r.is_aa) && ['functional_rating','admin_rating'].includes(st);
  const $body = $('#training-body').empty();

  (r.training_lines||[]).forEach(l=>{
    $body.append(`
      <tr data-lid="${l.id}">
        <td><input type="text" class="trn-name" value="${esc(l.name||'')}" ${canEdit?'':'readonly'} placeholder="Training description…"/></td>
        <td><textarea class="trn-comment" ${canEdit?'':'readonly'}>${esc(l.comments||'')}</textarea></td>
        <td>${esc(l.requester_name||'–')}</td>
      </tr>`);
  });

  if(canEdit){
    $('#training-add-line').show();
    $('#training-btn-group').html(`<button class="btn btn-secondary save-comp-btn" data-sec="training"><i class="fas fa-save"></i> Save Training</button>`);
  } else {
    $('#training-add-line').hide();
    $('#training-btn-group').empty();
  }
}

// ════════════════════════════════════════════════════════════
//  CURRENT ASSESSMENT
// ════════════════════════════════════════════════════════════
function renderCurrentAssess(r){
  const st=r.state;
  const canEdit=(r.is_fa||r.is_aa)&&['admin_rating','functional_rating','reviewer_rating'].includes(st);
  const $body=$('#curr-assess-body').empty();

  // The current_assessment lines represent rows (AA, FA, Reviewer)
  // But from screenshot, rows are "Assessment By" roles with a dropdown choice
  // We replicate the exact screenshot layout: each row is a rater
  const roleRows=[
    {label:'Administrative Appraiser', field:'administrative_supervisor_rating', isRole:r.is_aa, editState:'admin_rating'},
    {label:'Functional Appraiser',     field:'functional_supervisor_rating',     isRole:r.is_fa, editState:'functional_rating'},
    {label:'Functional Reviewer',      field:'reviewer_rating',                  isRole:r.is_reviewer, editState:'reviewer_rating'},
  ];

  // Get existing assessment values from first line (or defaults)
  const assessLine = (r.current_assessment||[])[0];
  const aType = assessLine?assessLine.assessment_type:'none';

  roleRows.forEach(role=>{
    const rowEditable = role.isRole && st===role.editState;
    const selId=`ca-${role.field}`;
    $body.append(`
      <tr data-role="${role.field}">
        <td style="font-weight:500">${role.label}</td>
        <td>${rowEditable
          ?`<select class="curr-assess-sel" id="${selId}">${optHtml(CURRENT_ASSESS_OPTIONS,aType)}</select>`
          :`<span>${aType==='none'?'–':aType}</span>`
        }</td>
      </tr>`);
  });

  if(canEdit) initSelect2('#curr-assess-body .curr-assess-sel');

  const $bg=$('#curr-assess-btn-group').empty();
  if(r.is_aa&&st==='admin_rating') $bg.append(`<button class="btn btn-secondary save-comp-btn" data-sec="current_assessment"><i class="fas fa-save"></i> Save Assessment</button>`);
  if(r.is_fa&&st==='functional_rating') $bg.append(`<button class="btn btn-secondary save-comp-btn" data-sec="current_assessment"><i class="fas fa-save"></i> Save Assessment</button>`);
  if(r.is_reviewer&&st==='reviewer_rating') $bg.append(`<button class="btn btn-secondary save-comp-btn" data-sec="current_assessment"><i class="fas fa-save"></i> Save Assessment</button>`);
}

// ════════════════════════════════════════════════════════════
//  POTENTIAL ASSESSMENT
// ════════════════════════════════════════════════════════════
function renderPotentialAssess(r){
  const st=r.state;
  const canEdit=(r.is_fa||r.is_aa)&&['admin_rating','functional_rating','reviewer_rating'].includes(st);
  const $body=$('#pot-assess-body').empty();

  const roleRows=[
    {label:'Administrative Appraiser', field:'administrative_supervisor_rating', isRole:r.is_aa, editState:'admin_rating'},
    {label:'Functional Appraiser',     field:'functional_supervisor_rating',     isRole:r.is_fa, editState:'functional_rating'},
    {label:'Functional Reviewer',      field:'reviewer_rating',                  isRole:r.is_reviewer, editState:'reviewer_rating'},
  ];
  const potLine = (r.potential_assessment||[])[0];
  const pType = potLine?potLine.assessment_type:'none';

  roleRows.forEach(role=>{
    const rowEditable = role.isRole && st===role.editState;
    const selId=`pa-${role.field}`;
    $body.append(`
      <tr data-role="${role.field}">
        <td style="font-weight:500">${role.label}</td>
        <td>${rowEditable
          ?`<select class="pot-assess-sel" id="${selId}">${optHtml(POTENTIAL_ASSESS_OPTIONS,pType)}</select>`
          :`<span>${pType==='none'?'–':pType}</span>`
        }</td>
      </tr>`);
  });

  if(canEdit) initSelect2('#pot-assess-body .pot-assess-sel');

  const $bg=$('#pot-assess-btn-group').empty();
  if(r.is_aa&&st==='admin_rating') $bg.append(`<button class="btn btn-secondary save-comp-btn" data-sec="potential_assessment"><i class="fas fa-save"></i> Save Potential</button>`);
  if(r.is_fa&&st==='functional_rating') $bg.append(`<button class="btn btn-secondary save-comp-btn" data-sec="potential_assessment"><i class="fas fa-save"></i> Save Potential</button>`);
  if(r.is_reviewer&&st==='reviewer_rating') $bg.append(`<button class="btn btn-secondary save-comp-btn" data-sec="potential_assessment"><i class="fas fa-save"></i> Save Potential</button>`);
}

// ════════════════════════════════════════════════════════════
//  PENDING APPROVALS
// ════════════════════════════════════════════════════════════
function loadPendingApprovals(){
  const $c=$('#pending-table').html('<div class="loader-wrap"><div class="loader"></div></div>');
  rpc('/pms/api/pending-approvals').then(r=>{
    const items=r.pending||[];
    if(!items.length){ $c.html('<div class="empty-state"><i class="fas fa-check-double"></i><p>No pending actions.</p></div>'); return; }
    const actionLabel = {
      approve_gs:'Approve Goal Setting', hyr_rating:'HYR Review', hyr_submit:'Submit HYR',
      aa_rating:'AA Rating', fa_rating:'FA Rating', reviewer_rating:'Reviewer Rating',
    };
    const rows=items.map(it=>`
      <tr>
        <td><strong>${esc(it.employee_name)}</strong></td>
        <td>${esc(it.name)}</td>
        <td>${typeLabel(it.type_of_pms)}</td>
        <td>${stateBadge(it.state)}</td>
        <td><span class="badge bg-blue">${actionLabel[it.action_type]||it.action_type}</span></td>
        <td>${it.submitted_date||'–'}</td>
        <td>
          ${it.action_type==='approve_gs'?`
            <button class="btn btn-success btn-sm pending-approve-gs" data-id="${it.id}"><i class="fas fa-check"></i> Approve</button>
            <button class="btn btn-warning btn-sm pending-return-gs" data-id="${it.id}" style="margin-top:4px"><i class="fas fa-undo"></i> Return</button>
          `:`<button class="btn btn-primary btn-sm open-appraisal" data-id="${it.id}"><i class="fas fa-eye"></i> Open</button>`}
        </td>
      </tr>`).join('');
    $c.html(`<table><thead><tr>
      <th>Employee</th><th>Appraisal</th><th>Type</th><th>Status</th><th>Action Required</th><th>Submitted</th><th></th>
    </tr></thead><tbody>${rows}</tbody></table>`);
  }).fail(e=>toast('Failed: '+e,'error'));
}

// ════════════════════════════════════════════════════════════
//  COLLECT RATINGS HELPERS
// ════════════════════════════════════════════════════════════
function collectRatingLines(tbodyId, ratingClass){
  const lines=[];
  $(`${tbodyId} tr`).each(function(){
    const $r=$(this); const lid=$r.data('lid');
    if(!lid) return;
    const obj={id:parseInt(lid)};
    obj.self_rating = parseInt($r.find('.kra-self').val())||0;
    obj.administrative_supervisor_rating = parseInt($r.find(`.${ratingClass}-aa, .comp-aa, .kra-aa`).val())||0;
    obj.functional_supervisor_rating = parseInt($r.find(`.${ratingClass}-fa, .comp-fa, .kra-fa`).val())||0;
    obj.reviewer_rating = parseInt($r.find(`.${ratingClass}-rev, .comp-rev, .kra-rev`).val())||0;
    lines.push(obj);
  });
  return lines;
}

// ── Select2 init ──────────────────────────────────────────
function initSelect2(selector){
  $(selector).each(function(){
    if(!$(this).hasClass('select2-hidden-accessible')){
      $(this).select2({width:'100%',minimumResultsForSearch:Infinity});
    }
  });
}

// ════════════════════════════════════════════════════════════
//  REPORTING
// ════════════════════════════════════════════════════════════

const Rpt = {
  data: [],          // full dataset loaded from API
  filtered: [],      // after applying filters
  filterMeta: {      // dropdown options loaded once
    years: [], managers: [], employees: [], departments: []
  },
  metaLoaded: false,
  view: 'cards'      // 'cards' | 'list'
};

// ── Colour helper for score bars ──────────────────────────
function scoreColor(val, max){
  const pct = max > 0 ? val/max : 0;
  if(pct >= 0.75) return '#27AE60';
  if(pct >= 0.5)  return '#F39C12';
  return '#E74C3C';
}

function fmt(v, dp){ return (v === null || v === undefined || isNaN(v)) ? '–' : parseFloat(v).toFixed(dp||1); }

// ── Load reporting meta (filter dropdowns) ────────────────
function loadReportingMeta(){
  return rpc('/pms/api/reporting-meta').then(function(r){
    if(!r) return;
    Rpt.filterMeta = r;

    // Populate year dropdown
    const $yr = $('#rpt-filter-year');
    (r.years||[]).forEach(function(y){
      $yr.append(`<option value="${y.id}">${esc(y.name)}</option>`);
    });
    // Manager dropdown
    const $mgr = $('#rpt-filter-manager');
    (r.managers||[]).forEach(function(m){
      $mgr.append(`<option value="${m.id}">${esc(m.name)}</option>`);
    });
    // Employee dropdown
    const $emp = $('#rpt-filter-employee');
    (r.employees||[]).forEach(function(e){
      $emp.append(`<option value="${e.id}">${esc(e.name)}</option>`);
    });
    // Department dropdown
    const $dept = $('#rpt-filter-dept');
    (r.departments||[]).forEach(function(d){
      $dept.append(`<option value="${d.id}">${esc(d.name)}</option>`);
    });
  }).fail(function(){ /* silently ignore if not accessible */ });
}

// ── Load report data ──────────────────────────────────────
function loadReportingData(filters){
  filters = filters || {};
  $('#rpt-cards-grid').html('<div class="loader-wrap" style="grid-column:1/-1"><div class="loader"></div></div>');
  $('#rpt-list-body').html('<tr><td colspan="14" style="text-align:center;padding:30px"><div class="loader" style="margin:0 auto"></div></td></tr>');
  updateReportSummary([]);

  return rpc('/pms/api/reporting-data', {filters: filters}).then(function(r){
    if(!r || r.error){ toast(r ? r.error : 'Failed to load reporting data','error'); return; }
    Rpt.data = r.records || [];
    Rpt.filtered = Rpt.data;
    renderReportingResults(Rpt.filtered);
  }).fail(function(e){ toast('Reporting error: '+e,'error'); });
}

// ── Apply client-side filters (instant, no re-fetch) ─────
function applyReportFilters(){
  const year  = $('#rpt-filter-year').val();
  const type  = $('#rpt-filter-type').val();
  const state = $('#rpt-filter-state').val();
  const mgr   = $('#rpt-filter-manager').val();
  const emp   = $('#rpt-filter-employee').val();
  const dept  = $('#rpt-filter-dept').val();

  Rpt.filtered = Rpt.data.filter(function(r){
    if(year  && String(r.pms_year_id) !== year)   return false;
    if(type  && r.type_of_pms !== type)            return false;
    if(state && r.state !== state)                 return false;
    if(mgr   && String(r.manager_id) !== mgr)     return false;
    if(emp   && String(r.employee_id) !== emp)     return false;
    if(dept  && String(r.department_id) !== dept)  return false;
    return true;
  });

  renderReportingResults(Rpt.filtered);
}

// ── Render both views + summary ───────────────────────────
function renderReportingResults(records){
  updateReportSummary(records);
  $('#rpt-result-count').text(records.length + ' record' + (records.length===1?'':'s') + ' found');

  if(Rpt.view === 'cards') renderReportCards(records);
  else                     renderReportList(records);
}

// ── Summary strip ─────────────────────────────────────────
function updateReportSummary(records){
  $('#rsum-total').text(records.length);
  if(!records.length){
    $('#rsum-avg-kra,#rsum-avg-lc,#rsum-avg-fc,#rsum-avg-overall').text('–');
    return;
  }
  function avg(field){
    const vals = records.map(r=>parseFloat(r[field])||0);
    return (vals.reduce((a,b)=>a+b,0)/vals.length).toFixed(1);
  }
  $('#rsum-avg-kra').text(avg('final_kra_score'));
  $('#rsum-avg-lc').text(avg('final_lc_score'));
  $('#rsum-avg-fc').text(avg('final_fc_score'));
  $('#rsum-avg-overall').text(avg('overall_score'));
}

// ── CARDS VIEW ────────────────────────────────────────────
function renderReportCards(records){
  const $grid = $('#rpt-cards-grid').empty();

  if(!records.length){
    $grid.html(`<div class="no-results" style="grid-column:1/-1">
      <i class="fas fa-search"></i><p>No appraisals match your filters.</p>
    </div>`);
    return;
  }

  records.forEach(function(r){
    const kra   = fmt(r.final_kra_score);
    const lc    = fmt(r.final_lc_score);
    const fc    = fmt(r.final_fc_score);
    const ca    = fmt(r.current_assessment_score);
    const pa    = fmt(r.potential_assessment_score);
    const total = fmt(r.overall_score);

    // Score bars (assume max 100 for overall, 40 for KRA, 25 each for LC/FC)
    function bar(label, val, max, colorClass){
      const pct = max > 0 ? Math.min((parseFloat(val)||0)/max*100,100) : 0;
      const color = scoreColor(parseFloat(val)||0, max);
      return `<div class="score-bar-row">
        <span>${label}</span>
        <div class="score-bar-track"><div class="score-bar-fill" style="width:${pct}%;background:${color}"></div></div>
        <span>${val}</span>
      </div>`;
    }

    const card = `
      <div class="appr-card open-appraisal" data-id="${r.id}" title="Click to open">
        <div class="appr-card-header">
          <div>
            <div class="appr-card-name">${esc(r.employee_name||'–')}</div>
            <div class="appr-card-meta">
              ${esc(r.department||'–')} &nbsp;·&nbsp; ${esc(r.period||r.name||'–')}
            </div>
          </div>
          <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px">
            ${stateBadge(r.state)}
            <span class="badge bg-gray">${typeLabel(r.type_of_pms)}</span>
          </div>
        </div>
        <div class="appr-card-body">
          <!-- KRA/LC chips -->
          <div class="appr-kra-counts" style="margin-bottom:10px">
            <span class="kra-chip"><i class="fas fa-bullseye"></i> ${r.kra_count||0} KRAs</span>
            <span class="kra-chip lc"><i class="fas fa-users-cog"></i> ${r.lc_count||0} LC</span>
            <span class="kra-chip fc"><i class="fas fa-cogs"></i> ${r.fc_count||0} FC</span>
          </div>
          <!-- Score bars -->
          ${bar('KRA Score', kra, 40, 'primary')}
          ${bar('LC Score',  lc,  25, 'info')}
          ${bar('FC Score',  fc,  25, 'accent')}
          <!-- Score mini-grid -->
          <div class="appr-score-grid" style="margin-top:10px">
            <div class="appr-score-item info"><div class="asv">${ca}</div><div class="asl">Curr.Assess</div></div>
            <div class="appr-score-item acc"><div class="asv">${pa}</div><div class="asl">Potential</div></div>
            <div class="appr-score-item"><div class="asv">${r.manager_name ? esc(r.manager_name.split(' ')[0]) : '–'}</div><div class="asl">Manager</div></div>
          </div>
          <!-- Overall score footer -->
          <div class="appr-overall">
            <span class="appr-overall-lbl"><i class="fas fa-trophy"></i> Overall Score</span>
            <span class="appr-overall-val">${total}</span>
          </div>
        </div>
      </div>`;
    $grid.append(card);
  });
}

// ── LIST VIEW ─────────────────────────────────────────────
function renderReportList(records){
  const $body = $('#rpt-list-body').empty();

  if(!records.length){
    $body.html(`<tr><td colspan="14"><div class="no-results">
      <i class="fas fa-search"></i><p>No appraisals match your filters.</p>
    </div></td></tr>`);
    return;
  }

  records.forEach(function(r){
    $body.append(`<tr>
      <td><strong>${esc(r.employee_name||'–')}</strong></td>
      <td>${esc(r.department||'–')}</td>
      <td>${esc(r.period||r.name||'–')}</td>
      <td>${typeLabel(r.type_of_pms)}</td>
      <td>${stateBadge(r.state)}</td>
      <td style="text-align:center"><strong>${r.kra_count||0}</strong></td>
      <td style="text-align:center"><strong>${r.lc_count||0}</strong></td>
      <td style="text-align:right;font-weight:600">${fmt(r.final_kra_score)}</td>
      <td style="text-align:right;font-weight:600">${fmt(r.final_lc_score)}</td>
      <td style="text-align:right;font-weight:600">${fmt(r.final_fc_score)}</td>
      <td style="text-align:center">${esc(r.current_assessment_score||'–')}</td>
      <td style="text-align:center">${esc(r.potential_assessment_score||'–')}</td>
      <td style="text-align:right;font-weight:800;color:var(--primary);font-size:.95rem">${fmt(r.overall_score)}</td>
      <td><button class="btn btn-primary btn-sm open-appraisal" data-id="${r.id}"><i class="fas fa-eye"></i></button></td>
    </tr>`);
  });
}

// ── Export CSV ────────────────────────────────────────────
function exportReportCSV(records){
  if(!records.length){ toast('No data to export.','info'); return; }
  const cols = ['Employee','Department','Period','Type','Status','KRAs','LC','KRA Score','LC Score','FC Score','Current Assess.','Potential','Overall Score'];
  const rows = [cols.join(',')];
  records.forEach(function(r){
    rows.push([
      '"'+(r.employee_name||'').replace(/"/g,'""')+'"',
      '"'+(r.department||'').replace(/"/g,'""')+'"',
      '"'+(r.period||r.name||'').replace(/"/g,'""')+'"',
      r.type_of_pms||'',
      r.state||'',
      r.kra_count||0,
      r.lc_count||0,
      fmt(r.final_kra_score),
      fmt(r.final_lc_score),
      fmt(r.final_fc_score),
      r.current_assessment_score||'',
      r.potential_assessment_score||'',
      fmt(r.overall_score)
    ].join(','));
  });
  const blob = new Blob([rows.join('\n')], {type:'text/csv'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'pms_report_'+new Date().toISOString().slice(0,10)+'.csv';
  a.click();
  URL.revokeObjectURL(a.href);
}

// ── Init reporting page (called once on first open, then on each open) ──
function initReportingPage(){
  // Load meta dropdowns only once
  const metaPromise = Rpt.metaLoaded
    ? $.Deferred().resolve().promise()
    : loadReportingMeta().then(function(){ Rpt.metaLoaded = true; });

  metaPromise.always(function(){
    // Only fetch data if not yet loaded
    if(Rpt.data.length === 0){
      loadReportingData({});
    } else {
      renderReportingResults(Rpt.filtered);
    }
  });
}

// ════════════════════════════════════════════════════════════
//  EVENT LISTENERS
// ════════════════════════════════════════════════════════════
$(function(){
  // ── Init: set username from meta tag (injected by controller) ──
  const uname = App.user.name || 'Employee';
  $('#sb-username,#dash-username').text(uname);

  // Load dashboard immediately — no blocking calls at startup
  loadDashboard();

  // ── Nav ──
  $(document).on('click','.nav-item',function(){
    const page=$(this).data('page');
    showPage(page);
    if(page==='appraisals'){
      $('#appraisals-table').html('<div class="loader-wrap"><div class="loader"></div></div>');
      loadAppraisals(recs=>renderAppraisalsTable(recs,'#appraisals-table'));
    }
    if(page==='pending-approvals') loadPendingApprovals();
    if(page==='reporting') initReportingPage();
  });

  // ── Refresh ──
  $('#refresh-btn').on('click',function(){
    $(this).find('i').addClass('fa-spin');
    loadDashboard();
    setTimeout(()=>$(this).find('i').removeClass('fa-spin'),900);
  });

  // ── Back ──
  $('#back-detail').on('click',()=>showPage('appraisals'));

  // ── Open appraisal ──
  $(document).on('click','.open-appraisal',function(){ openAppraisal($(this).data('id')); });

  // ── Section nav ──
  $(document).on('click','.snav-btn',function(){
    $('.snav-btn').removeClass('active'); $(this).addClass('active');
    const $target = $(`#${$(this).data('target')}`);
    if($target.length) $('html,body').animate({scrollTop:$target.offset().top-80},350);
  });

  // ── GOAL SETTING ──
  // Add line
  $('#goal-add-line').on('click',function(){
    const row=buildGoalRow({id:null,name:'',weightage:0,pms_uom:'',target:''},true);
    $('#goal-body').append(row);
    initSelect2('#goal-body .uom-sel');
    updateWBar();
  });
  $(document).on('input change','#goal-body .wt-input',updateWBar);
  $(document).on('click','.row-del',function(){ $(this).closest('tr').remove(); updateWBar(); });

  // Save goals
  $(document).on('click','#save-goals-btn',function(){
    const lines=collectGoalLines();
    if(!validateGoalLines(lines)) return;
    const $b=$(this).prop('disabled',true).html('<i class="fas fa-spinner fa-spin"></i> Saving…');
    rpc('/pms/api/save-goals',{appraisal_id:App.currentId,lines}).then(r=>{
      r.error?toast(r.error,'error'):toast(r.message,'success');
    }).fail(e=>toast(e,'error')).always(()=>$b.prop('disabled',false).html('<i class="fas fa-save"></i> Save'));
  });

  // Submit goal setting
  $(document).on('click','#submit-gs-btn',function(){
    const lines=collectGoalLines();
    if(!validateGoalLines(lines)) return;
    const $b=$(this).prop('disabled',true).html('<i class="fas fa-spinner fa-spin"></i> Submitting…');
    rpc('/pms/api/save-goals',{appraisal_id:App.currentId,lines}).then(r=>{
      if(r.error){ toast(r.error,'error'); return $.Deferred().reject(); }
      return rpc('/pms/api/submit-goal-setting',{appraisal_id:App.currentId});
    }).then(r=>{
      if(!r) return;
      r.error?toast(r.error,'error'):(toast(r.message,'success'),openAppraisal(App.currentId));
    }).fail(e=>{ if(e) toast(e,'error'); }).always(()=>$b.prop('disabled',false).html('<i class="fas fa-paper-plane"></i> Submit Goal Setting to Manager'));
  });

  // Manager approve GS
  $(document).on('click','#approve-gs-btn,.pending-approve-gs',function(){
    const id=$(this).data('id')||App.currentId;
    if(!confirm('Approve this Goal Setting and move to Mid Year Review?')) return;
    const $b=$(this).prop('disabled',true);
    rpc('/pms/api/manager-approve-goal-setting',{appraisal_id:id}).then(r=>{
      r.error?toast(r.error,'error'):(toast(r.message,'success'),id===App.currentId?openAppraisal(id):loadPendingApprovals());
    }).fail(e=>toast(e,'error')).always(()=>$b.prop('disabled',false));
  });

  // Open return modal
  $(document).on('click','#return-gs-btn,.pending-return-gs',function(){
    App.managerReturnId=$(this).data('id')||App.currentId;
    $('#return-reason').val('');
    $('#modal-return').css('display','flex').addClass('open');
  });

  // Confirm return
  $('#confirm-return-btn').on('click',function(){
    const reason=$('#return-reason').val().trim();
    if(!reason){ toast('Please enter a reason.','error'); return; }
    const $b=$(this).prop('disabled',true).html('<i class="fas fa-spinner fa-spin"></i> Returning…');
    rpc('/pms/api/manager-return-goal-setting',{appraisal_id:App.managerReturnId,reason}).then(r=>{
      r.error?toast(r.error,'error'):(toast(r.message,'success'),$('#modal-return').removeClass('open'),
        App.managerReturnId===App.currentId?openAppraisal(App.currentId):loadPendingApprovals());
    }).fail(e=>toast(e,'error')).always(()=>$b.prop('disabled',false).html('<i class="fas fa-undo"></i> Return to Employee'));
  });

  // ── HYR ──
  $(document).on('click','#save-hyr-btn',function(){
    const lines=collectHyrLines();
    const $b=$(this).prop('disabled',true).html('<i class="fas fa-spinner fa-spin"></i> Saving…');
    rpc('/pms/api/save-hyr-lines',{appraisal_id:App.currentId,lines}).then(r=>{
      r.error?toast(r.error,'error'):toast(r.message,'success');
    }).fail(e=>toast(e,'error')).always(()=>$b.prop('disabled',false).html('<i class="fas fa-save"></i> Save Mid Year Lines'));
  });

  $(document).on('click','#submit-hyr-btn',function(){
    const $b=$(this).prop('disabled',true).html('<i class="fas fa-spinner fa-spin"></i> Submitting…');
    rpc('/pms/api/submit-hyr',{appraisal_id:App.currentId}).then(r=>{
      r.error?toast(r.error,'error'):(toast(r.message,'success'),openAppraisal(App.currentId));
    }).fail(e=>toast(e,'error')).always(()=>$b.prop('disabled',false).html('<i class="fas fa-paper-plane"></i> Submit for Mid Year Review'));
  });

  $(document).on('click','#submit-hyr-mgr-btn',function(){
    if(!confirm('Submit Mid Year Review and move to Full Year Review?')) return;
    const $b=$(this).prop('disabled',true).html('<i class="fas fa-spinner fa-spin"></i> Submitting…');
    rpc('/pms/api/submit-hyr-manager',{appraisal_id:App.currentId}).then(r=>{
      r.error?toast(r.error,'error'):(toast(r.message,'success'),openAppraisal(App.currentId));
    }).fail(e=>toast(e,'error')).always(()=>$b.prop('disabled',false).html('<i class="fas fa-check-double"></i> Submit Mid Year Review'));
  });

  // ── FYR Self Rating ──
  $(document).on('click','#save-kra-self',function(){
    const lines=[];
    $('#kra-body tr').each(function(){
      const $r=$(this); const lid=$r.data('lid'); if(!lid) return;
      lines.push({id:parseInt(lid),self_rating:parseInt($r.find('.kra-self').val())||0});
    });
    const $b=$(this).prop('disabled',true).html('<i class="fas fa-spinner fa-spin"></i> Saving…');
    rpc('/pms/api/save-kra-self-rating',{appraisal_id:App.currentId,lines}).then(r=>{
      r.error?toast(r.error,'error'):toast(r.message,'success');
    }).fail(e=>toast(e,'error')).always(()=>$b.prop('disabled',false).html('<i class="fas fa-save"></i> Save Self Rating'));
  });

  $(document).on('click','#submit-fyr-btn',function(){
    if(!confirm('Submit your Full Year self-rating?')) return;
    const $b=$(this).prop('disabled',true).html('<i class="fas fa-spinner fa-spin"></i> Submitting…');
    rpc('/pms/api/submit-fyr',{appraisal_id:App.currentId}).then(r=>{
      r.error?toast(r.error,'error'):(toast(r.message,'success'),openAppraisal(App.currentId));
    }).fail(e=>toast(e,'error')).always(()=>$b.prop('disabled',false).html('<i class="fas fa-paper-plane"></i> Submit Full Year Review'));
  });

  // ── Save ratings (AA/FA/Reviewer) via generic button ──
  $(document).on('click','.save-comp-btn',function(){
    const sec=$(this).data('sec');
    const r=App.appraisal;
    const lines=[];

    if(sec==='kra'){
      $('#kra-body tr').each(function(){
        const $row=$(this); const lid=$row.data('lid'); if(!lid) return;
        lines.push({id:parseInt(lid),
          administrative_supervisor_rating:parseInt($row.find('.kra-aa').val())||0,
          functional_supervisor_rating:parseInt($row.find('.kra-fa').val())||0,
          reviewer_rating:parseInt($row.find('.kra-rev').val())||0});
      });
    } else if(['fc','lc'].includes(sec)){
      const tbodyId = sec==='fc'?'#fc-body':'#lc-body';
      $(tbodyId+' tr').each(function(){
        const $row=$(this); const lid=$row.data('lid'); if(!lid) return;
        lines.push({id:parseInt(lid),
          administrative_supervisor_rating:parseInt($row.find('.comp-aa').val())||0,
          functional_supervisor_rating:parseInt($row.find('.comp-fa').val())||0,
          reviewer_rating:parseInt($row.find('.comp-rev').val())||0});
      });
    } else if(sec==='training'){
      $('#training-body tr').each(function(){
        const $row=$(this); const lid=$row.data('lid'); if(!lid) return;
        lines.push({id:parseInt(lid),name:$row.find('.trn-name').val(),comments:$row.find('.trn-comment').val()});
      });
    } else if(sec==='current_assessment'){
      const assessLine = (r.current_assessment||[])[0];
      if(assessLine){
        const aType=$('#curr-assess-body .curr-assess-sel').val()||assessLine.assessment_type;
        lines.push({id:assessLine.id,
          assessment_type:aType,
          administrative_supervisor_rating:assessLine.administrative_supervisor_rating||0,
          functional_supervisor_rating:assessLine.functional_supervisor_rating||0,
          reviewer_rating:assessLine.reviewer_rating||0});
      }
    } else if(sec==='potential_assessment'){
      const potLine=(r.potential_assessment||[])[0];
      if(potLine){
        const pType=$('#pot-assess-body .pot-assess-sel').val()||potLine.assessment_type;
        lines.push({id:potLine.id,
          assessment_type:pType,
          administrative_supervisor_rating:potLine.administrative_supervisor_rating||0,
          functional_supervisor_rating:potLine.functional_supervisor_rating||0,
          reviewer_rating:potLine.reviewer_rating||0});
      }
    }

    const $b=$(this).prop('disabled',true).html('<i class="fas fa-spinner fa-spin"></i> Saving…');
    const origHtml='<i class="fas fa-save"></i> '+$(this).text().trim().replace('Saving…','');
    rpc('/pms/api/save-ratings',{appraisal_id:App.currentId,section:sec,lines}).then(res=>{
      res.error?toast(res.error,'error'):toast(res.message,'success');
    }).fail(e=>toast(e,'error')).always(()=>$b.prop('disabled',false).html(origHtml));
  });

  // ── KRA rating submit buttons ──
  $(document).on('click','#save-ratings-kra-aa,#save-ratings-kra-fa,#save-ratings-kra-rev',function(){
    const lines=[];
    $('#kra-body tr').each(function(){
      const $r=$(this); const lid=$r.data('lid'); if(!lid) return;
      lines.push({id:parseInt(lid),
        administrative_supervisor_rating:parseInt($r.find('.kra-aa').val())||0,
        functional_supervisor_rating:parseInt($r.find('.kra-fa').val())||0,
        reviewer_rating:parseInt($r.find('.kra-rev').val())||0});
    });
    const $b=$(this).prop('disabled',true).html('<i class="fas fa-spinner fa-spin"></i> Saving…');
    rpc('/pms/api/save-ratings',{appraisal_id:App.currentId,section:'kra',lines}).then(r=>{
      r.error?toast(r.error,'error'):toast(r.message,'success');
    }).fail(e=>toast(e,'error')).always(()=>$b.prop('disabled',false).html('<i class="fas fa-save"></i> Save Rating'));
  });

  $(document).on('click','#submit-aa-btn',function(){
    if(!confirm('Submit AA rating to Functional Appraiser?')) return;
    const $b=$(this).prop('disabled',true).html('<i class="fas fa-spinner fa-spin"></i>…');
    rpc('/pms/api/submit-aa-rating',{appraisal_id:App.currentId}).then(r=>{
      r.error?toast(r.error,'error'):(toast(r.message,'success'),openAppraisal(App.currentId));
    }).fail(e=>toast(e,'error')).always(()=>$b.prop('disabled',false).html('<i class="fas fa-check"></i> Submit AA Rating'));
  });

  $(document).on('click','#submit-fa-btn',function(){
    if(!confirm('Submit FA rating to Reviewer?')) return;
    const $b=$(this).prop('disabled',true).html('<i class="fas fa-spinner fa-spin"></i>…');
    rpc('/pms/api/submit-fa-rating',{appraisal_id:App.currentId}).then(r=>{
      r.error?toast(r.error,'error'):(toast(r.message,'success'),openAppraisal(App.currentId));
    }).fail(e=>toast(e,'error')).always(()=>$b.prop('disabled',false).html('<i class="fas fa-check"></i> Submit FA Rating'));
  });

  $(document).on('click','#submit-rev-btn',function(){
    if(!confirm('Submit Reviewer rating to HR?')) return;
    const $b=$(this).prop('disabled',true).html('<i class="fas fa-spinner fa-spin"></i>…');
    rpc('/pms/api/submit-reviewer-rating',{appraisal_id:App.currentId}).then(r=>{
      r.error?toast(r.error,'error'):(toast(r.message,'success'),openAppraisal(App.currentId));
    }).fail(e=>toast(e,'error')).always(()=>$b.prop('disabled',false).html('<i class="fas fa-check"></i> Submit Reviewer Rating'));
  });

  // ── Training add line ──
  $('#training-add-line').on('click',function(){
    $('#training-body').append(`
      <tr data-lid="">
        <td><input type="text" class="trn-name" placeholder="Training description…"/></td>
        <td><textarea class="trn-comment" placeholder="Comments…"></textarea></td>
        <td>${App.user.name}</td>
      </tr>`);
  });

  // ── REPORTING EVENTS ──────────────────────────────────────

  // Apply filters button — re-filter the already-loaded data
  $(document).on('click','#rpt-apply-btn', function(){
    applyReportFilters();
  });

  // Clear filters
  $(document).on('click','#rpt-clear-btn', function(){
    $('#rpt-filter-year,#rpt-filter-type,#rpt-filter-state,#rpt-filter-manager,#rpt-filter-employee,#rpt-filter-dept').val('');
    Rpt.filtered = Rpt.data;
    renderReportingResults(Rpt.filtered);
  });

  // View toggle — Cards / List
  $(document).on('click','.vt-btn', function(){
    const view = $(this).data('view');
    Rpt.view = view;
    $('.vt-btn').removeClass('active');
    $(this).addClass('active');
    if(view === 'cards'){
      $('#rpt-cards-view').show();
      $('#rpt-list-view').hide();
      renderReportCards(Rpt.filtered);
    } else {
      $('#rpt-cards-view').hide();
      $('#rpt-list-view').show();
      renderReportList(Rpt.filtered);
    }
  });

  // Export CSV
  $(document).on('click','#rpt-export-btn', function(){
    exportReportCSV(Rpt.filtered);
  });

  // Refresh on reporting page
  $(document).on('click','#refresh-btn', function(){
    const page = $('.nav-item.active').data('page');
    if(page === 'reporting'){
      Rpt.data = []; Rpt.filtered = [];
      loadReportingData({});
    }
  });

  // ── Modal dismiss ──
  $(document).on('click','[data-dismiss]',function(){
    const $m = $(`#${$(this).data('dismiss')}`);
    $m.removeClass('open');
    // Delay display:none until after transition
    setTimeout(() => { if (!$m.hasClass('open')) $m.css('display',''); }, 250);
  });
  $(document).on('click','.modal-ov',function(e){
    if($(e.target).hasClass('modal-ov')){
      $(this).removeClass('open');
      const $m = $(this);
      setTimeout(() => { if (!$m.hasClass('open')) $m.css('display',''); }, 250);
    }
  });

  // ── Sidebar toggle (mobile) ──
  $('#sb-toggle').on('click',()=>$('#sidebar').toggleClass('open'));
  function checkMobile(){ if($(window).width()<768) $('#sb-toggle').show(); else { $('#sb-toggle').hide(); $('#sidebar').removeClass('open'); } }
  $(window).on('resize',checkMobile); checkMobile();
});