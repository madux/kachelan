# -*- coding: utf-8 -*-
from odoo import models, fields, api


class WfpGapAnalysis(models.Model):
    _name = 'wfp.gap.analysis'
    _description = 'Workforce Gap Analysis'
    _inherit = ['mail.thread', 'mail.activity.mixin']
    _order = 'date desc, id desc'
    _rec_name = 'name'

    name = fields.Char(
        string='Reference',
        required=True,
        copy=False,
        readonly=True,
        default='New',
    )
    title = fields.Char(string='Analysis Title', required=True, tracking=True)
    department_id = fields.Many2one('hr.department', string='Department', tracking=True)
    date          = fields.Date(string='Analysis Date', required=True, default=fields.Date.today, tracking=True)
    period        = fields.Char(string='Period / Year', required=True)
    state = fields.Selection([
        ('draft',     'Draft'),
        ('confirmed', 'Confirmed'),
        ('approved',  'Approved'),
    ], default='draft', string='Status', tracking=True)

    responsible_id = fields.Many2one('res.users', string='Responsible', default=lambda self: self.env.user)

    # ── Source References ─────────────────────────────────────────────────────
    demand_forecast_id = fields.Many2one(
        'wfp.demand.forecast',
        string='Demand Forecast Reference',
        domain=[('state', 'in', ['submitted', 'approved'])],
    )
    supply_analysis_id = fields.Many2one(
        'wfp.supply.analysis',
        string='Supply Analysis Reference',
        domain=[('state', 'in', ['confirmed', 'approved'])],
    )

    # ── Summary Numbers ───────────────────────────────────────────────────────
    total_demand    = fields.Integer(string='Total Demand (Positions Needed)', default=0, tracking=True)
    total_supply    = fields.Integer(string='Total Supply (Available Staff)',  default=0, tracking=True)
    total_gap       = fields.Integer(
        string='Net Gap',
        compute='_compute_totals',
        store=True,
    )
    gap_type_summary= fields.Char(
        string='Overall Gap Assessment',
        compute='_compute_totals',
        store=True,
    )

    # ── Gap Lines ─────────────────────────────────────────────────────────────
    gap_line_ids = fields.One2many(
        'wfp.gap.line',
        'gap_analysis_id',
        string='Gap Lines',
    )

    # ── Risk Classification ───────────────────────────────────────────────────
    overstaffed_roles  = fields.Integer(
        string='Overstaffed Roles',
        compute='_compute_line_counts',
        store=True,
    )
    shortage_roles     = fields.Integer(
        string='Shortage Roles',
        compute='_compute_line_counts',
        store=True,
    )
    critical_risk_roles= fields.Integer(
        string='Critical Risk Roles',
        compute='_compute_line_counts',
        store=True,
    )

    # ── Recommendations ───────────────────────────────────────────────────────
    recommendations = fields.Html(string='Recommendations', help='Actions to close identified gaps')
    notes           = fields.Html(string='Analysis Notes')

    company_id = fields.Many2one(
        'res.company',
        default=lambda self: self.env.company,
        required=True,
    )

    @api.model_create_multi
    def create(self, vals_list):
        for vals in vals_list:
            if vals.get('name', 'New') == 'New':
                vals['name'] = self.env['ir.sequence'].next_by_code('wfp.gap.analysis') or 'New'
        return super().create(vals_list)

    @api.depends('total_demand', 'total_supply')
    def _compute_totals(self):
        for rec in self:
            gap = (rec.total_demand or 0) - (rec.total_supply or 0)
            rec.total_gap = gap
            if gap > 0:
                rec.gap_type_summary = 'Shortage (%d positions)' % gap
            elif gap < 0:
                rec.gap_type_summary = 'Overstaffed (%d excess)' % abs(gap)
            else:
                rec.gap_type_summary = 'Balanced'

    @api.depends('gap_line_ids.gap_type')
    def _compute_line_counts(self):
        for rec in self:
            lines = rec.gap_line_ids
            rec.overstaffed_roles   = len(lines.filtered(lambda l: l.gap_type == 'overstaffed'))
            rec.shortage_roles      = len(lines.filtered(lambda l: l.gap_type == 'shortage'))
            rec.critical_risk_roles = len(lines.filtered(lambda l: l.gap_type == 'critical_risk'))

    def action_confirm(self):
        self.write({'state': 'confirmed'})

    def action_approve(self):
        self.write({'state': 'approved'})

    def action_reset_draft(self):
        self.write({'state': 'draft'})


class WfpGapLine(models.Model):
    _name = 'wfp.gap.line'
    _description = 'Workforce Gap Analysis — Line'
    _order = 'criticality desc, job_title'

    gap_analysis_id = fields.Many2one(
        'wfp.gap.analysis',
        string='Gap Analysis',
        required=True,
        ondelete='cascade',
    )
    job_title       = fields.Char(string='Role / Position', required=True)
    job_id          = fields.Many2one('hr.job', string='Job Position')
    department_id   = fields.Many2one('hr.department', string='Department')

    demand_count    = fields.Integer(string='Required (Demand)', default=0)
    supply_count    = fields.Integer(string='Available (Supply)', default=0)
    gap_count       = fields.Integer(
        string='Gap',
        compute='_compute_gap',
        store=True,
    )
    gap_type        = fields.Selection([
        ('shortage',      'Skill / Staff Shortage'),
        ('overstaffed',   'Overstaffing'),
        ('critical_risk', 'Critical Risk Role'),
    ], string='Gap Type', compute='_compute_gap', store=True)

    criticality = fields.Selection([
        ('low',      'Low'),
        ('medium',   'Medium'),
        ('high',     'High'),
        ('critical', 'Critical'),
    ], string='Criticality', default='medium')

    skill_shortage_desc  = fields.Text(string='Skill Shortages Identified')
    proposed_solution    = fields.Selection([
        ('recruit',    'External Recruitment'),
        ('promote',    'Internal Promotion'),
        ('train',      'Training & Development'),
        ('contract',   'Contract / Temporary'),
        ('restructure','Restructuring'),
        ('redundancy', 'Manage Redundancy'),
    ], string='Proposed Solution')
    notes = fields.Char(string='Notes')

    @api.depends('demand_count', 'supply_count')
    def _compute_gap(self):
        for line in self:
            gap = (line.demand_count or 0) - (line.supply_count or 0)
            line.gap_count = gap
            if gap > 0:
                line.gap_type = 'shortage'
            elif gap < 0:
                line.gap_type = 'overstaffed'
            else:
                line.gap_type = 'critical_risk'
