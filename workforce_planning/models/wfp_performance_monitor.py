# -*- coding: utf-8 -*-
from odoo import models, fields, api


class WfpPerformanceMonitor(models.Model):
    _name = 'wfp.performance.monitor'
    _description = 'Workforce Performance & Productivity Monitoring'
    _inherit = ['mail.thread', 'mail.activity.mixin']
    _order = 'period desc, id desc'
    _rec_name = 'name'

    name = fields.Char(string='Reference', required=True, copy=False, readonly=True, default='New')
    title           = fields.Char(string='Report Title', required=True, tracking=True)
    department_id   = fields.Many2one('hr.department', string='Department', tracking=True)
    period          = fields.Char(string='Reporting Period', required=True, tracking=True,
                                  help='e.g. Q1 2026 or January 2026')
    report_date     = fields.Date(string='Report Date', default=fields.Date.today)
    state = fields.Selection([
        ('draft','Draft'),('submitted','Submitted'),('approved','Approved'),
    ], default='draft', tracking=True)
    responsible_id  = fields.Many2one('res.users', default=lambda self: self.env.user)

    # ── Headcount ─────────────────────────────────────────────────────────────
    total_headcount     = fields.Integer(string='Total Headcount',      default=0)
    active_headcount    = fields.Integer(string='Active Employees',     default=0)
    on_leave_count      = fields.Integer(string='On Leave',             default=0)

    # ── Utilization & Productivity ────────────────────────────────────────────
    workforce_utilization   = fields.Float(string='Workforce Utilization (%)', default=0.0,
                                           digits=(5,1), tracking=True,
                                           help='% of available working hours productively used')
    avg_output_score        = fields.Float(string='Avg Employee Output Score (0–100)', default=0.0,
                                           digits=(5,1))
    efficiency_index        = fields.Float(string='Efficiency Index (%)', default=0.0, digits=(5,1),
                                           help='Output achieved vs standard/target output')
    overtime_hours_monthly  = fields.Float(string='Overtime Hours (This Period)',  default=0.0, digits=(7,1))

    # ── Absenteeism ───────────────────────────────────────────────────────────
    absenteeism_rate        = fields.Float(string='Absenteeism Rate (%)', default=0.0,
                                           digits=(5,2), tracking=True,
                                           help='(Absent days / Total working days) × 100')
    total_absent_days       = fields.Float(string='Total Absent Days (Period)', default=0.0)
    total_working_days      = fields.Float(string='Total Working Days (Period)', default=0.0)

    # ── Attrition ─────────────────────────────────────────────────────────────
    attrition_rate          = fields.Float(string='Attrition Rate (%)', default=0.0,
                                           digits=(5,2), tracking=True,
                                           help='(Leavers in period / Avg headcount) × 100')
    leavers_count           = fields.Integer(string='Leavers (Period)', default=0)
    voluntary_leavers       = fields.Integer(string='Voluntary Leavers', default=0)
    involuntary_leavers     = fields.Integer(string='Involuntary Leavers / Terminations', default=0)

    # ── Productivity Line Details ─────────────────────────────────────────────
    productivity_line_ids   = fields.One2many('wfp.performance.unit.line', 'monitor_id',
                                               string='Unit Productivity Details')

    # ── Key Observations ──────────────────────────────────────────────────────
    key_highlights          = fields.Html(string='Key Highlights / Achievements')
    improvement_areas       = fields.Html(string='Areas for Improvement')
    recommended_actions     = fields.Html(string='Recommended Actions')
    notes                   = fields.Html(string='Notes')

    company_id  = fields.Many2one('res.company', default=lambda self: self.env.company)

    @api.model_create_multi
    def create(self, vals_list):
        for vals in vals_list:
            if vals.get('name', 'New') == 'New':
                vals['name'] = self.env['ir.sequence'].next_by_code('wfp.performance.monitor') or 'New'
        return super().create(vals_list)

    @api.onchange('total_absent_days', 'total_working_days')
    def _onchange_absenteeism(self):
        if self.total_working_days:
            self.absenteeism_rate = round(self.total_absent_days / self.total_working_days * 100, 2)

    def action_submit(self):  self.write({'state': 'submitted'})
    def action_approve(self): self.write({'state': 'approved'})
    def action_draft(self):   self.write({'state': 'draft'})


class WfpPerformanceUnitLine(models.Model):
    _name = 'wfp.performance.unit.line'
    _description = 'Performance Monitor — Unit/Team Line'

    monitor_id      = fields.Many2one('wfp.performance.monitor', required=True, ondelete='cascade')
    unit_name       = fields.Char(string='Unit / Team', required=True)
    department_id   = fields.Many2one('hr.department', string='Department')
    headcount       = fields.Integer(string='Headcount', default=0)
    utilization_pct = fields.Float(string='Utilization (%)', default=0.0, digits=(5,1))
    output_score    = fields.Float(string='Output Score', default=0.0, digits=(5,1))
    absenteeism_pct = fields.Float(string='Absenteeism (%)', default=0.0, digits=(5,2))
    notes           = fields.Char(string='Notes')
