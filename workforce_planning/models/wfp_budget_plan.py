# -*- coding: utf-8 -*-
from odoo import models, fields, api


class WfpBudgetPlan(models.Model):
    _name = 'wfp.budget.plan'
    _description = 'Workforce Budgeting & Cost Planning'
    _inherit = ['mail.thread', 'mail.activity.mixin']
    _order = 'period desc, id desc'
    _rec_name = 'name'

    name = fields.Char(string='Reference', required=True, copy=False, readonly=True, default='New')
    title           = fields.Char(string='Budget Plan Title', required=True, tracking=True)
    department_id   = fields.Many2one('hr.department', string='Department', tracking=True)
    period          = fields.Char(string='Fiscal Period / Year', required=True, tracking=True)
    state = fields.Selection([
        ('draft','Draft'),('submitted','Submitted'),('approved','Approved'),('active','Active'),('closed','Closed'),
    ], default='draft', tracking=True)

    responsible_id  = fields.Many2one('res.users', default=lambda self: self.env.user)
    approver_id     = fields.Many2one('res.users', string='Approved By', tracking=True)
    approval_date   = fields.Date(string='Approval Date', tracking=True)

    currency_id     = fields.Many2one('res.currency', default=lambda self: self.env.company.currency_id)

    # ── Payroll ───────────────────────────────────────────────────────────────
    payroll_budget  = fields.Monetary(string='Payroll Budget',       currency_field='currency_id', tracking=True)
    payroll_actual  = fields.Monetary(string='Actual Payroll Spend', currency_field='currency_id')
    payroll_variance= fields.Monetary(string='Payroll Variance',
                                      compute='_compute_variances', store=True, currency_field='currency_id')

    # ── Benefits ─────────────────────────────────────────────────────────────
    benefits_budget = fields.Monetary(string='Benefits Budget',      currency_field='currency_id')
    benefits_actual = fields.Monetary(string='Actual Benefits Spend',currency_field='currency_id')
    benefits_variance=fields.Monetary(string='Benefits Variance',
                                      compute='_compute_variances', store=True, currency_field='currency_id')

    # ── Training ─────────────────────────────────────────────────────────────
    training_budget = fields.Monetary(string='Training Budget',      currency_field='currency_id')
    training_actual = fields.Monetary(string='Actual Training Spend',currency_field='currency_id')
    training_variance=fields.Monetary(string='Training Variance',
                                       compute='_compute_variances', store=True, currency_field='currency_id')

    # ── Overtime ─────────────────────────────────────────────────────────────
    overtime_budget = fields.Monetary(string='Overtime Budget',      currency_field='currency_id')
    overtime_actual = fields.Monetary(string='Actual Overtime Spend',currency_field='currency_id')
    overtime_variance=fields.Monetary(string='Overtime Variance',
                                       compute='_compute_variances', store=True, currency_field='currency_id')

    # ── Recruitment ───────────────────────────────────────────────────────────
    recruitment_budget = fields.Monetary(string='Recruitment Budget', currency_field='currency_id')
    recruitment_actual = fields.Monetary(string='Actual Recruitment Spend', currency_field='currency_id')

    # ── Totals ────────────────────────────────────────────────────────────────
    total_budget    = fields.Monetary(string='Total Workforce Budget',
                                      compute='_compute_totals', store=True, currency_field='currency_id')
    total_actual    = fields.Monetary(string='Total Actual Spend',
                                      compute='_compute_totals', store=True, currency_field='currency_id')
    total_variance  = fields.Monetary(string='Total Variance',
                                      compute='_compute_totals', store=True, currency_field='currency_id')
    budget_utilisation = fields.Float(string='Budget Utilisation (%)',
                                      compute='_compute_totals', store=True, digits=(5,1))

    # ── Line Items ────────────────────────────────────────────────────────────
    cost_line_ids   = fields.One2many('wfp.budget.cost.line', 'budget_id', string='Detailed Cost Lines')

    # ── Narrative ─────────────────────────────────────────────────────────────
    budget_justification= fields.Html(string='Budget Justification',
                                      help='For government budgets: explain recurrent expenditure drivers')
    notes               = fields.Html(string='Notes')
    company_id          = fields.Many2one('res.company', default=lambda self: self.env.company)

    @api.model_create_multi
    def create(self, vals_list):
        for vals in vals_list:
            if vals.get('name', 'New') == 'New':
                vals['name'] = self.env['ir.sequence'].next_by_code('wfp.budget.plan') or 'New'
        return super().create(vals_list)

    @api.depends('payroll_budget', 'payroll_actual', 'benefits_budget', 'benefits_actual',
                 'training_budget', 'training_actual', 'overtime_budget', 'overtime_actual',
                 'recruitment_budget', 'recruitment_actual')
    def _compute_variances(self):
        for rec in self:
            rec.payroll_variance   = rec.payroll_budget  - rec.payroll_actual
            rec.benefits_variance  = rec.benefits_budget - rec.benefits_actual
            rec.training_variance  = rec.training_budget - rec.training_actual
            rec.overtime_variance  = rec.overtime_budget - rec.overtime_actual

    @api.depends('payroll_budget', 'benefits_budget', 'training_budget', 'overtime_budget', 'recruitment_budget',
                 'payroll_actual', 'benefits_actual', 'training_actual', 'overtime_actual', 'recruitment_actual')
    def _compute_totals(self):
        for rec in self:
            rec.total_budget = (rec.payroll_budget + rec.benefits_budget + rec.training_budget +
                                rec.overtime_budget + rec.recruitment_budget)
            rec.total_actual = (rec.payroll_actual + rec.benefits_actual + rec.training_actual +
                                rec.overtime_actual + rec.recruitment_actual)
            rec.total_variance = rec.total_budget - rec.total_actual
            rec.budget_utilisation = (
                round(rec.total_actual / rec.total_budget * 100, 1) if rec.total_budget else 0.0
            )

    def action_submit(self):
        self.write({'state': 'submitted'})

    def action_approve(self):
        self.write({'state': 'approved', 'approver_id': self.env.user.id, 'approval_date': fields.Date.today()})

    def action_activate(self):  self.write({'state': 'active'})
    def action_close(self):     self.write({'state': 'closed'})
    def action_draft(self):     self.write({'state': 'draft'})


class WfpBudgetCostLine(models.Model):
    _name = 'wfp.budget.cost.line'
    _description = 'Workforce Budget — Detailed Cost Line'
    _order = 'cost_category, description'

    budget_id       = fields.Many2one('wfp.budget.plan', required=True, ondelete='cascade')
    cost_category   = fields.Selection([
        ('payroll',     'Payroll'),
        ('benefits',    'Benefits & Allowances'),
        ('training',    'Training & Development'),
        ('recruitment', 'Recruitment'),
        ('overtime',    'Overtime'),
        ('welfare',     'Staff Welfare'),
        ('other',       'Other'),
    ], string='Category', required=True, default='payroll')
    description     = fields.Char(string='Description', required=True)
    currency_id     = fields.Many2one(related='budget_id.currency_id')
    budgeted_amount = fields.Monetary(string='Budgeted Amount', currency_field='currency_id')
    actual_amount   = fields.Monetary(string='Actual Amount',   currency_field='currency_id')
    variance        = fields.Monetary(string='Variance', compute='_compute_variance', store=True,
                                      currency_field='currency_id')
    notes           = fields.Char(string='Notes')

    @api.depends('budgeted_amount', 'actual_amount')
    def _compute_variance(self):
        for line in self:
            line.variance = line.budgeted_amount - line.actual_amount
