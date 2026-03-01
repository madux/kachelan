# -*- coding: utf-8 -*-
from odoo import models, fields, api


class WfpRecruitmentPlan(models.Model):
    _name = 'wfp.recruitment.plan'
    _description = 'Workforce Recruitment & Talent Acquisition Plan'
    _inherit = ['mail.thread', 'mail.activity.mixin']
    _order = 'date_required asc, id desc'
    _rec_name = 'name'

    name = fields.Char(
        string='Reference',
        required=True, copy=False, readonly=True, default='New',
    )
    title = fields.Char(string='Plan Title', required=True, tracking=True)
    department_id   = fields.Many2one('hr.department', string='Department', tracking=True)
    period          = fields.Char(string='Period / Year', required=True)
    state = fields.Selection([
        ('draft',       'Draft'),
        ('submitted',   'Submitted'),
        ('approved',    'Approved'),
        ('in_progress', 'In Progress'),
        ('completed',   'Completed'),
        ('cancelled',   'Cancelled'),
    ], default='draft', string='Status', tracking=True)

    responsible_id  = fields.Many2one('res.users', string='Responsible', default=lambda self: self.env.user)
    gap_analysis_id = fields.Many2one('wfp.gap.analysis', string='Gap Analysis Reference',
                                      domain=[('state', '=', 'approved')])

    # ── Strategy ──────────────────────────────────────────────────────────────
    hiring_strategy = fields.Selection([
        ('external',   'External Hire'),
        ('internal',   'Internal Promotion / Transfer'),
        ('graduate',   'Graduate Recruitment'),
        ('contract',   'Contract / Temporary Staff'),
        ('outsource',  'Outsourcing'),
        ('mixed',      'Mixed Strategy'),
    ], string='Primary Hiring Strategy', required=True, default='external', tracking=True)

    total_positions  = fields.Integer(string='Total Positions to Fill', default=0, tracking=True)
    date_required    = fields.Date(string='Target Completion Date', tracking=True)

    # ── Cost ─────────────────────────────────────────────────────────────────
    currency_id         = fields.Many2one('res.currency', default=lambda self: self.env.company.currency_id)
    cost_per_hire       = fields.Monetary(string='Estimated Cost per Hire',   currency_field='currency_id')
    total_budget        = fields.Monetary(string='Total Recruitment Budget',  currency_field='currency_id')
    actual_spend        = fields.Monetary(string='Actual Spend to Date',      currency_field='currency_id')

    budget_utilisation  = fields.Float(
        string='Budget Utilisation (%)',
        compute='_compute_budget_utilisation',
        store=True,
        digits=(5,1),
    )

    # ── Position Lines ────────────────────────────────────────────────────────
    position_line_ids = fields.One2many(
        'wfp.recruitment.position.line',
        'plan_id',
        string='Positions',
    )

    # ── Notes ─────────────────────────────────────────────────────────────────
    selection_criteria = fields.Html(string='Selection Criteria / Qualifications Required')
    sourcing_strategy  = fields.Html(string='Sourcing Strategy & Channels')
    notes              = fields.Html(string='Additional Notes')

    company_id = fields.Many2one('res.company', default=lambda self: self.env.company, required=True)

    @api.model_create_multi
    def create(self, vals_list):
        for vals in vals_list:
            if vals.get('name', 'New') == 'New':
                vals['name'] = self.env['ir.sequence'].next_by_code('wfp.recruitment.plan') or 'New'
        return super().create(vals_list)

    @api.depends('total_budget', 'actual_spend')
    def _compute_budget_utilisation(self):
        for rec in self:
            rec.budget_utilisation = (
                round(rec.actual_spend / rec.total_budget * 100, 1)
                if rec.total_budget else 0.0
            )

    def action_submit(self):    self.write({'state': 'submitted'})
    def action_approve(self):   self.write({'state': 'approved'})
    def action_progress(self):  self.write({'state': 'in_progress'})
    def action_complete(self):  self.write({'state': 'completed'})
    def action_cancel(self):    self.write({'state': 'cancelled'})
    def action_draft(self):     self.write({'state': 'draft'})


class WfpRecruitmentPositionLine(models.Model):
    _name = 'wfp.recruitment.position.line'
    _description = 'Recruitment Plan — Position Line'
    _order = 'priority, job_title'

    plan_id         = fields.Many2one('wfp.recruitment.plan', required=True, ondelete='cascade')
    job_title       = fields.Char(string='Job Title / Role', required=True)
    job_id          = fields.Many2one('hr.job', string='Job Position')
    department_id   = fields.Many2one('hr.department', string='Department')
    count_required  = fields.Integer(string='Count', default=1)
    priority        = fields.Selection([
        ('low','Low'),('medium','Medium'),('high','High'),('critical','Critical'),
    ], string='Priority', default='medium')
    strategy        = fields.Selection([
        ('external','External'),('internal','Internal'),
        ('graduate','Graduate'),('contract','Contract'),
    ], string='Strategy', default='external')
    target_date     = fields.Date(string='Target Date')
    status          = fields.Selection([
        ('open','Open'),('in_progress','Sourcing'),
        ('shortlisted','Shortlisted'),('offered','Offer Made'),('filled','Filled'),
    ], string='Status', default='open')
    notes           = fields.Char(string='Notes')
