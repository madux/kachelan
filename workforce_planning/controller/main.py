# -*- coding: utf-8 -*-
"""
Workforce Planning Portal Controller
Route:  /wfp-portal
Serves the standalone WFP dashboard HTML interface.
This controller must be added to (or alongside) the existing pms_portal module.
"""
import json
import os
from odoo import http, fields
from odoo.http import request, Response
import logging
from odoo.tools import file_path

_logger = logging.getLogger(__name__)


class WFPPortalController(http.Controller):

    # ─── Portal page ─────────────────────────────────────────────────────────
    # @http.route('/wfp-portal', type='http', auth='user', website=False)
    # def wfp_portal(self, **kw):
    #     """Serve the WFP portal HTML file, injecting user context."""
    #     # Load HTML from the addon's static directory
    #     # Adjust the path to match where you place wfp_portal.html in your addon:
    #     #   <module>/static/html/wfp_portal.html
    #     html_path = os.path.join(
    #         os.path.dirname(__file__),
    #         '..', 'static', 'html', 'workforce_planning.html'
    #     )
    #     if not os.path.exists(html_path):
    #         return Response(
    #             '<p style="font-family:sans-serif;padding:24px">WFP Portal HTML not found at: '
    #             + html_path + '</p>',
    #             content_type='text/html'
    #         )

    #     with open(html_path, 'r', encoding='utf-8') as f:
    #         html = f.read()

    #     user = request.env.user
    #     data = {
    #         'user_name':   user.name,
    #         'user_id':     user.id,
    #     }
    #     html = html.replace(
    #         '</head>',
    #         f'<meta name="wfp-user-data" content=\'{json.dumps(data)}\'></head>',
    #         1
    #     )
    #     return request.make_response(html, headers=[('Content-Type', 'text/html')])
    @http.route('/wfp-portal', type='http', auth='user', website=False)
    def wfp_portal(self, **kw):
        template_path = file_path('workforce_planning/static/src/html/workforce_planning.html')
        if not template_path:
            return "PMS Portal HTML file not found."
        with open(template_path, 'r', encoding='utf-8') as f:
            html = f.read()
        # employee = self._get_employee()
        # data = {
        #     'user_name': request.env.user.name,
        #     'employee_id': employee.id if employee else False,
        #     'employee_name': employee.name if employee else '',
        # }
        user = request.env.user
        data = {
            'user_name':   user.name,
            'user_id':     user.id,
        }
        html = html.replace('</head>',
            f'<meta name="wfp-user-data" content=\'{json.dumps(data)}\'></head>', 1)
        return request.make_response(html, headers=[('Content-Type', 'text/html')])

    # ─── Dashboard aggregate route ────────────────────────────────────────────
    @http.route('/pms/api/wfp/dashboard', type='json', auth='user', methods=['POST'])
    def wfp_dashboard(self, **kw):
        """
        Aggregate KPI data from all WFP models.
        Returns a unified payload consumed by the portal's JS engine.
        """
        out = {
            'performance': [], 'budget': [], 'supply': [],
            'gap': [], 'risk': [], 'recruitment': [],
            'demand': [], 'succession': [], 'training': [],
        }

        def model(name):
            try:
                return request.env[name].sudo()
            except KeyError:
                return None

        # ── Performance monitors ──
        # PM = model('wfp.performance.monitor')
        PM = request.env['wfp.performance.monitor'].sudo().search([])
        if PM:
            for r in PM:#.search([], order='id desc', limit=100):
                out['performance'].append({
                    'id': r.id, 'name': r.name, 'title': r.title or '',
                    'department': r.department_id.name if r.department_id else '',
                    'period': r.period or '', 'state': r.state,
                    'total_headcount': r.total_headcount or 0,
                    'active_headcount': r.active_headcount or 0,
                    'workforce_utilization': float(r.workforce_utilization or 0),
                    'absenteeism_rate': float(r.absenteeism_rate or 0),
                    'attrition_rate': float(r.attrition_rate or 0),
                    'efficiency_index': float(r.efficiency_index or 0),
                    'avg_output_score': float(r.avg_output_score or 0),
                    'overtime_hours_monthly': float(r.overtime_hours_monthly or 0),
                    'leavers_count': r.leavers_count or 0,
                    'total_working_days': float(r.total_working_days or 0),
                    'total_absent_days': float(r.total_absent_days or 0),
                    'voluntary_leavers': r.voluntary_leavers or 0,
                    'create_date': r.create_date.strftime('%Y-%m-%d') if r.create_date else '',
                    'created_by': r.create_uid.name if r.create_uid else '',
                })

        # ── Budget plans ──
        # BP = model('wfp.budget.plan')
        BP = request.env['wfp.budget.plan'].sudo().search([])
        if BP:
            for r in BP:#.search([], order='id desc', limit=100):
                out['budget'].append({
                    'id': r.id, 'name': r.name, 'title': r.title or '',
                    'department': r.department_id.name if r.department_id else '',
                    'period': r.period or '', 'state': r.state,
                    'payroll_budget': float(r.payroll_budget or 0),
                    'payroll_actual': float(r.payroll_actual or 0),
                    'payroll_variance': float(r.payroll_variance or 0),
                    'benefits_budget': float(r.benefits_budget or 0),
                    'benefits_actual': float(r.benefits_actual or 0),
                    'training_budget': float(r.training_budget or 0),
                    'training_actual': float(r.training_actual or 0),
                    'overtime_budget': float(r.overtime_budget or 0),
                    'overtime_actual': float(r.overtime_actual or 0),
                    'recruitment_budget': float(r.recruitment_budget or 0),
                    'recruitment_actual': float(r.recruitment_actual or 0),
                    'total_budget': float(r.total_budget or 0),
                    'total_actual': float(r.total_actual or 0),
                    'total_variance': float(r.total_variance or 0),
                    'budget_utilisation': float(r.budget_utilisation or 0),
                    'create_date': r.create_date.strftime('%Y-%m-%d') if r.create_date else '',
                    'created_by': r.create_uid.name if r.create_uid else '',
                })

        # ── Supply analysis ──
        SA = model('wfp.supply.analysis')
        SAs = request.env['wfp.supply.analysis'].sudo().search([])
        _logger.info(f"SUPPLY ANAYUUUUU, {SAs}")

        if SAs:
            SUPP_DATA = SA.search([], order='id desc', limit=100)
            _logger.info(f"SUPPLY ANAY, {SUPP_DATA}")
            for r in SAs:
                out['supply'].append({
                    'id': r.id, 'name': r.name,
                    'department': r.department_id.name if r.department_id else '',
                    'period': r.period or '', 'state': r.state,
                    'total_headcount': r.total_headcount or 0,
                    'vacancies': r.vacancies or 0,
                    'permanent_staff': r.permanent_staff or 0,
                    'contract_staff': r.contract_staff or 0,
                    'avg_age': float(r.avg_age or 0),
                    'avg_experience_years': float(r.avg_experience_years or 0),
                    'pct_under_30': float(r.pct_under_30 or 0),
                    'pct_30_to_40': float(r.pct_30_to_40 or 0),
                    'pct_40_to_50': float(r.pct_40_to_50 or 0),
                    'pct_over_50': float(r.pct_over_50 or 0),
                    'pct_male': float(r.pct_male or 0),
                    'pct_female': float(r.pct_female or 0),
                    'pct_high_performers': float(r.pct_high_performers or 0),
                    'pct_meets_expectation': float(r.pct_meets_expectation or 0),
                    'pct_below_expectation': float(r.pct_below_expectation or 0),
                    'retirement_risk_count': r.retirement_risk_count or 0,
                    'male_count': r.male_count or 0,
                    'female_count': r.female_count or 0,
                    'create_date': r.create_date.strftime('%Y-%m-%d') if r.create_date else '',
                    'created_by': r.create_uid.name if r.create_uid else '',
                })
            _logger.info(f"SUPPLY ANAY2222222222, {out.get('supply')}")

        # ── Gap analysis ──
        GA = model('wfp.gap.analysis')
        GAs = request.env['wfp.gap.analysis'].sudo().search([])
        if GA:
            for r in GAs: #GA.search([], order='id desc', limit=100):
                out['gap'].append({
                    'id': r.id, 'name': r.name, 'title': r.title or '',
                    'department': r.department_id.name if r.department_id else '',
                    'period': r.period or '', 'state': r.state,
                    'total_demand': r.total_demand or 0,
                    'total_supply': r.total_supply or 0,
                    'total_gap': r.total_gap or 0,
                    'shortage_roles': r.shortage_roles or 0,
                    'overstaffed_roles': r.overstaffed_roles or 0,
                    'critical_risk_roles': r.critical_risk_roles or 0,
                    'gap_type_summary': r.gap_type_summary or '',
                    'date': r.date.strftime('%Y-%m-%d') if r.date else '',
                    'create_date': r.create_date.strftime('%Y-%m-%d') if r.create_date else '',
                    'created_by': r.create_uid.name if r.create_uid else '',
                })

        # ── Risk register ──
        # RR = model('wfp.risk.register')
        RR = request.env['wfp.risk.register'].sudo().search([])
        if RR:
            for r in RR:#.search([], order='id desc', limit=100):
                out['risk'].append({
                    'id': r.id, 'name': r.name, 'risk_title': r.risk_title or '',
                    'department': r.department_id.name if r.department_id else '',
                    'period': r.period or '',
                    'risk_type': r.risk_type or '',
                    'risk_level': r.risk_level or '',
                    'state': r.state,
                    'employees_at_risk': r.employees_at_risk or 0,
                    'probability_pct': float(r.probability_pct or 0),
                    'estimated_impact': float(r.estimated_impact or 0),
                    'risk_score': float(r.risk_score or 0),
                    'mitigation_status': r.mitigation_status or '',
                    'mitigation_deadline': r.mitigation_deadline.strftime('%Y-%m-%d') if r.mitigation_deadline else '',
                    'affected_roles': r.affected_roles or '',
                    'create_date': r.create_date.strftime('%Y-%m-%d') if r.create_date else '',
                    'created_by': r.create_uid.name if r.create_uid else '',
                })

        # ── Recruitment plans ──
        # RP = model('wfp.recruitment.plan')
        RP = request.env['wfp.recruitment.plan'].sudo().search([])

        if RP:
            for r in RP:#.search([], order='id desc', limit=100):
                out['recruitment'].append({
                    'id': r.id, 'name': r.name, 'title': r.title or '',
                    'department': r.department_id.name if r.department_id else '',
                    'period': r.period or '', 'state': r.state,
                    'hiring_strategy': r.hiring_strategy or '',
                    'total_positions': r.total_positions or 0,
                    'cost_per_hire': float(r.cost_per_hire or 0),
                    'total_budget': float(r.total_budget or 0),
                    'actual_spend': float(r.actual_spend or 0),
                    'budget_utilisation': float(r.budget_utilisation or 0),
                    'date_required': r.date_required.strftime('%Y-%m-%d') if r.date_required else '',
                    'create_date': r.create_date.strftime('%Y-%m-%d') if r.create_date else '',
                    'created_by': r.create_uid.name if r.create_uid else '',
                })

        # ── Demand forecasts ──
        # DF = model('wfp.demand.forecast')
        DF = request.env['wfp.demand.forecast'].sudo().search([])

        if DF:
            for r in DF:#.search([], order='id desc', limit=100):
                out['demand'].append({
                    'id': r.id, 'name': r.name, 'title': r.title or '',
                    'department': r.department_id.name if r.department_id else '',
                    'forecast_year': r.forecast_year or '', 'state': r.state,
                    'current_headcount': r.current_headcount or 0,
                    'projected_headcount': r.projected_headcount or 0,
                    'net_demand': r.net_demand or 0,
                    'budget_projection': float(r.budget_projection or 0),
                    'create_date': r.create_date.strftime('%Y-%m-%d') if r.create_date else '',
                    'created_by': r.create_uid.name if r.create_uid else '',
                })

        # ── Succession plans ──
        # SP = model('wfp.succession.plan')
        SP = request.env['wfp.succession.plan'].sudo().search([])
        if SP:
            for r in SP: #.search([], order='id desc', limit=100):
                out['succession'].append({
                    'id': r.id, 'name': r.name, 'title': r.title or '',
                    'department': r.department_id.name if r.department_id else '',
                    'period': r.period or '', 'state': r.state,
                    'critical_role': r.critical_role or '',
                    'role_criticality': r.role_criticality or '',
                    'incumbent': r.incumbent_id.name if r.incumbent_id else '',
                    'succession_risk': r.succession_risk or '',
                    'candidate_count': len(r.candidate_line_ids),
                    'expected_vacancy_date': r.expected_vacancy_date.strftime('%Y-%m-%d') if r.expected_vacancy_date else '',
                    'create_date': r.create_date.strftime('%Y-%m-%d') if r.create_date else '',
                    'created_by': r.create_uid.name if r.create_uid else '',
                })

        # ── Training plans ──
        # TP = model('wfp.training.plan')
        TP = request.env['wfp.training.plan'].sudo().search([])
        if TP:
            for r in TP:# .search([], order='id desc', limit=100):
                out['training'].append({
                    'id': r.id, 'name': r.name,
                    'program_name': r.program_name or '',
                    'department': r.department_id.name if r.department_id else '',
                    'period': r.period or '', 'state': r.state,
                    'training_type': r.training_type or '',
                    'target_employees': r.target_employees or 0,
                    'budget': float(r.budget or 0),
                    'actual_cost': float(r.actual_cost or 0),
                    'target_date': r.target_date.strftime('%Y-%m-%d') if r.target_date else '',
                    'provider': r.provider or '',
                    'venue': r.venue or '',
                    'create_date': r.create_date.strftime('%Y-%m-%d') if r.create_date else '',
                    'created_by': r.create_uid.name if r.create_uid else '',
                })

        # ── Departments & employees for dropdowns ──
        departments = []
        try:
            for d in request.env['hr.department'].sudo().search([]):
                departments.append({'id': d.id, 'name': d.name})
        except Exception:
            pass

        employees = []
        try:
            for e in request.env['hr.employee'].sudo().search([], limit=500):
                employees.append({'id': e.id, 'name': e.name})
        except Exception:
            pass

        return {
            'data': out,
            'departments': departments,
            'employees': employees,
        }

    # ─── Generic save route ───────────────────────────────────────────────────
    @http.route('/pms/api/wfp/save', type='json', auth='user', methods=['POST'])
    def wfp_save(self, model=None, values=None, record_id=None, **kw):
        """
        Create or update a record in any allowed WFP model.
        """
        ALLOWED = {
            'wfp.demand.forecast', 'wfp.demand.driver.line',
            'wfp.supply.analysis', 'wfp.supply.skill.line',
            'wfp.gap.analysis', 'wfp.gap.line',
            'wfp.recruitment.plan', 'wfp.recruitment.position.line',
            'wfp.training.plan',
            'wfp.succession.plan', 'wfp.succession.candidate.line',
            'wfp.budget.plan', 'wfp.budget.cost.line',
            'wfp.performance.monitor', 'wfp.performance.unit.line',
            'wfp.risk.register',
        }
        if not model or model not in ALLOWED:
            return {'error': f'Model "{model}" is not permitted.'}
        if not values:
            return {'error': 'No values provided.'}

        try:
            M = request.env[model].sudo()
        except KeyError:
            return {'error': f'Model {model} not found. Ensure workforce_planning module is installed.'}

        # Type coercion based on declared Odoo field types
        clean = {}
        for k, v in values.items():
            if k not in M._fields:
                continue
            ft = M._fields[k].type
            try:
                if ft == 'integer' and v not in (None, False, ''):
                    clean[k] = int(v)
                elif ft in ('float', 'monetary') and v not in (None, False, ''):
                    clean[k] = float(v)
                elif ft == 'boolean':
                    clean[k] = bool(v)
                elif ft == 'many2one':
                    clean[k] = int(v) if v not in (None, False, '', 0, '0') else False
                elif ft == 'date' and v:
                    clean[k] = v  # Odoo accepts 'YYYY-MM-DD' strings
                else:
                    clean[k] = v if v not in ('', None) else False
            except (ValueError, TypeError):
                clean[k] = v

        try:
            if record_id:
                rec = M.browse(int(record_id))
                if not rec.exists():
                    return {'error': 'Record not found.'}
                rec.write(clean)
                return {
                    'success': True,
                    'message': 'Record updated successfully.',
                    'id': rec.id,
                    'name': getattr(rec, 'name', ''),
                }
            else:
                rec = M.create(clean)
                return {
                    'success': True,
                    'message': 'Record created successfully.',
                    'id': rec.id,
                    'name': getattr(rec, 'name', ''),
                }
        except Exception as e:
            _logger.exception('WFP save error for model %s', model)
            return {'error': str(e)}

    # ─── Generic delete route ─────────────────────────────────────────────────
    @http.route('/pms/api/wfp/delete', type='json', auth='user', methods=['POST'])
    def wfp_delete(self, model=None, record_id=None, **kw):
        """Delete a record from any top-level WFP model."""
        ALLOWED = {
            'wfp.demand.forecast', 'wfp.supply.analysis',
            'wfp.gap.analysis', 'wfp.recruitment.plan',
            'wfp.training.plan', 'wfp.succession.plan',
            'wfp.budget.plan', 'wfp.performance.monitor',
            'wfp.risk.register',
        }
        if not model or model not in ALLOWED:
            return {'error': 'Model not permitted for deletion.'}
        if not record_id:
            return {'error': 'record_id is required.'}

        try:
            M = request.env[model].sudo()
        except KeyError:
            return {'error': f'Model {model} not found.'}

        try:
            rec = M.browse(int(record_id))
            if not rec.exists():
                return {'error': 'Record not found.'}
            name = getattr(rec, 'name', str(record_id))
            rec.unlink()
            return {'success': True, 'message': f'"{name}" deleted successfully.'}
        except Exception as e:
            _logger.exception('WFP delete error')
            return {'error': str(e)}

    # ─── State action route ───────────────────────────────────────────────────
    @http.route('/pms/api/wfp/action', type='json', auth='user', methods=['POST'])
    def wfp_action(self, model=None, record_id=None, action=None, **kw):
        """Trigger a workflow state-change method (approve, submit, etc.)."""
        ALLOWED_ACTIONS = {
            'action_confirm', 'action_approve', 'action_submit',
            'action_reset_draft', 'action_activate', 'action_complete',
            'action_progress', 'action_cancel', 'action_mitigate',
            'action_resolve', 'action_accept', 'action_reopen',
            'action_review',
        }
        if not model or not record_id or not action:
            return {'error': 'model, record_id and action are all required.'}
        if action not in ALLOWED_ACTIONS:
            return {'error': f'Action "{action}" is not permitted.'}

        try:
            M = request.env[model].sudo()
        except KeyError:
            return {'error': f'Model {model} not found.'}

        try:
            rec = M.browse(int(record_id))
            if not rec.exists():
                return {'error': 'Record not found.'}
            method = getattr(rec, action, None)
            if not method:
                return {'error': f'Action {action} is not defined on {model}.'}
            method()
            return {
                'success': True,
                'state': getattr(rec, 'state', ''),
                'message': f'Action completed successfully.',
            }
        except Exception as e:
            _logger.exception('WFP action error')
            return {'error': str(e)}