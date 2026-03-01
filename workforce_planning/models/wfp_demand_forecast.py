# -*- coding: utf-8 -*-
from odoo import models, fields, api
from odoo.exceptions import ValidationError


class WfpDemandForecast(models.Model):
    _name = 'wfp.demand.forecast'
    _description = 'Workforce Demand Forecasting'
    _inherit = ['mail.thread', 'mail.activity.mixin']
    _order = 'forecast_year desc, id desc'
    _rec_name = 'name'

    # ── Identity ──────────────────────────────────────────────────────────────
    name = fields.Char(
        string='Reference',
        required=True,
        copy=False,
        readonly=True,
        default='New',
    )
    title = fields.Char(
        string='Forecast Title',
        required=True,
        tracking=True,
        help='e.g. ICT Department 2027 Expansion',
    )
    department_id = fields.Many2one(
        'hr.department',
        string='Department',
        tracking=True,
    )
    forecast_year = fields.Char(
        string='Forecast Period / Year',
        required=True,
        tracking=True,
        help='e.g. 2027 or 2026-2028',
    )
    state = fields.Selection([
        ('draft',     'Draft'),
        ('submitted', 'Submitted'),
        ('approved',  'Approved'),
        ('rejected',  'Rejected'),
    ], default='draft', string='Status', tracking=True)

    responsible_id = fields.Many2one(
        'res.users',
        string='Prepared By',
        default=lambda self: self.env.user,
        tracking=True,
    )
    approver_id = fields.Many2one(
        'res.users',
        string='Approved By',
        tracking=True,
    )
    approval_date = fields.Date(string='Approval Date', tracking=True)

    # ── Headcount Numbers ─────────────────────────────────────────────────────
    current_headcount      = fields.Integer(string='Current Headcount',      default=0)
    projected_headcount    = fields.Integer(string='Projected Headcount Needed', default=0, tracking=True)
    net_demand             = fields.Integer(
        string='Net Additional Required',
        compute='_compute_net_demand',
        store=True,
    )

    # ── Business Drivers ──────────────────────────────────────────────────────
    driver_line_ids = fields.One2many(
        'wfp.demand.driver.line',
        'forecast_id',
        string='Business Growth Drivers',
    )

    # ── Budget ────────────────────────────────────────────────────────────────
    budget_projection       = fields.Monetary(string='Budget Projection',    currency_field='currency_id')
    currency_id             = fields.Many2one(
        'res.currency',
        default=lambda self: self.env.company.currency_id,
        required=True,
    )
    budget_approved         = fields.Boolean(string='Budget Approved', default=False)

    # ── Projects & Programs ───────────────────────────────────────────────────
    key_projects            = fields.Text(
        string='Key Projects / Programs',
        help='List the strategic projects or programs driving this demand',
    )
    technology_change_factor= fields.Text(
        string='Technology Change Factor',
        help='Describe automation, AI, or system changes affecting staffing',
    )

    # ── Forecast Lines ────────────────────────────────────────────────────────
    position_line_ids = fields.One2many(
        'wfp.demand.position.line',
        'forecast_id',
        string='Required Positions',
    )

    # ── Notes ─────────────────────────────────────────────────────────────────
    rationale = fields.Html(string='Forecast Rationale', help='Detailed reasoning and assumptions')

    company_id = fields.Many2one(
        'res.company',
        string='Company',
        default=lambda self: self.env.company,
        required=True,
    )

    # ── Computed ──────────────────────────────────────────────────────────────
    @api.depends('projected_headcount', 'current_headcount')
    def _compute_net_demand(self):
        for rec in self:
            rec.net_demand = (rec.projected_headcount or 0) - (rec.current_headcount or 0)

    @api.model_create_multi
    def create(self, vals_list):
        for vals in vals_list:
            if vals.get('name', 'New') == 'New':
                vals['name'] = self.env['ir.sequence'].next_by_code('wfp.demand.forecast') or 'New'
        return super().create(vals_list)

    # ── Actions ───────────────────────────────────────────────────────────────
    def action_submit(self):
        self.write({'state': 'submitted'})

    def action_approve(self):
        self.write({
            'state': 'approved',
            'approver_id': self.env.user.id,
            'approval_date': fields.Date.today(),
        })

    def action_reject(self):
        self.write({'state': 'rejected'})

    def action_reset_draft(self):
        self.write({'state': 'draft'})


class WfpDemandDriverLine(models.Model):
    _name = 'wfp.demand.driver.line'
    _description = 'Demand Forecast — Business Driver Line'
    _order = 'sequence, id'

    forecast_id = fields.Many2one(
        'wfp.demand.forecast',
        string='Forecast',
        required=True,
        ondelete='cascade',
    )
    sequence        = fields.Integer(string='Sequence', default=10)
    driver_type     = fields.Selection([
        ('business_growth', 'Business Growth'),
        ('budget',          'Budget Projection'),
        ('project',         'New Project / Program'),
        ('technology',      'Technology Change'),
        ('regulatory',      'Regulatory Requirement'),
        ('attrition',       'Attrition / Turnover Replacement'),
        ('other',           'Other'),
    ], string='Driver Type', required=True, default='business_growth')
    description     = fields.Char(string='Description', required=True)
    headcount_impact= fields.Integer(string='Headcount Impact', default=0,
                                     help='Positive = additional staff needed, Negative = reduction')
    notes           = fields.Char(string='Notes')


class WfpDemandPositionLine(models.Model):
    _name = 'wfp.demand.position.line'
    _description = 'Demand Forecast — Required Position Line'
    _order = 'priority, job_title'

    forecast_id  = fields.Many2one(
        'wfp.demand.forecast',
        string='Forecast',
        required=True,
        ondelete='cascade',
    )
    job_title       = fields.Char(string='Job Title / Role', required=True)
    job_id          = fields.Many2one('hr.job', string='Job Position')
    department_id   = fields.Many2one('hr.department', string='Department')
    count_required  = fields.Integer(string='Count Required', default=1)
    priority        = fields.Selection([
        ('low',      'Low'),
        ('medium',   'Medium'),
        ('high',     'High'),
        ('critical', 'Critical'),
    ], string='Priority', default='medium')
    required_by_date= fields.Date(string='Required By')
    key_competencies= fields.Text(string='Key Competencies Required')
    notes           = fields.Char(string='Notes')
