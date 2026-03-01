# -*- coding: utf-8 -*-
from odoo import models, fields, api


class WfpRiskRegister(models.Model):
    _name = 'wfp.risk.register'
    _description = 'Workforce Risk Register'
    _inherit = ['mail.thread', 'mail.activity.mixin']
    _order = 'risk_level desc, risk_type'
    _rec_name = 'name'

    name = fields.Char(string='Reference', required=True, copy=False, readonly=True, default='New')
    risk_title      = fields.Char(string='Risk Title', required=True, tracking=True)
    department_id   = fields.Many2one('hr.department', string='Department / Unit', tracking=True)
    period          = fields.Char(string='Period / Year', required=True)
    date_identified = fields.Date(string='Date Identified', default=fields.Date.today)
    state = fields.Selection([
        ('open',      'Open'),
        ('mitigating','Mitigating'),
        ('resolved',  'Resolved'),
        ('accepted',  'Accepted (Residual)'),
    ], default='open', string='Status', tracking=True)

    risk_owner_id   = fields.Many2one('res.users', string='Risk Owner', default=lambda self: self.env.user)

    # ── Risk Classification ───────────────────────────────────────────────────
    risk_type = fields.Selection([
        ('retirement',   'Retirement Wave'),
        ('turnover',     'High Turnover'),
        ('skill_dep',    'Critical Skill Dependency'),
        ('succession',   'Succession Gap'),
        ('compliance',   'Legal / Compliance'),
        ('productivity', 'Productivity Decline'),
        ('demographic',  'Demographic Imbalance'),
        ('budget',       'Budget / Cost Risk'),
        ('other',        'Other'),
    ], string='Risk Type', required=True, default='retirement', tracking=True)

    risk_level = fields.Selection([
        ('critical', 'Critical'),
        ('high',     'High'),
        ('medium',   'Medium'),
        ('low',      'Low'),
    ], string='Risk Level', required=True, default='medium', tracking=True)

    # ── Risk Measurement ──────────────────────────────────────────────────────
    probability_pct     = fields.Float(string='Probability (%)', default=0.0, digits=(5,1),
                                       help='Estimated likelihood of risk occurring (0–100%)')
    employees_at_risk   = fields.Integer(string='Employees at Risk', default=0)
    affected_roles      = fields.Char(string='Affected Roles / Positions')

    currency_id         = fields.Many2one('res.currency', default=lambda self: self.env.company.currency_id)
    estimated_impact    = fields.Monetary(string='Estimated Financial Impact',
                                          currency_field='currency_id',
                                          help='Estimated cost if this risk materialises')

    risk_score = fields.Float(
        string='Risk Score (Prob × Impact)',
        compute='_compute_risk_score',
        store=True,
        digits=(10,2),
    )

    # ── Description ───────────────────────────────────────────────────────────
    risk_description    = fields.Html(string='Risk Description',
                                      help='Detailed description, root causes and potential consequences')

    # ── Mitigation ────────────────────────────────────────────────────────────
    mitigation_plan     = fields.Html(string='Mitigation Plan')
    mitigation_owner_id = fields.Many2one('res.users', string='Mitigation Owner')
    mitigation_deadline = fields.Date(string='Mitigation Deadline')
    mitigation_status   = fields.Selection([
        ('not_started',  'Not Started'),
        ('in_progress',  'In Progress'),
        ('completed',    'Completed'),
    ], string='Mitigation Status', default='not_started', tracking=True)

    residual_risk_level = fields.Selection([
        ('critical','Critical'),('high','High'),('medium','Medium'),('low','Low'),
    ], string='Residual Risk Level (Post-Mitigation)', tracking=True)

    notes               = fields.Html(string='Additional Notes')
    company_id          = fields.Many2one('res.company', default=lambda self: self.env.company)

    @api.model_create_multi
    def create(self, vals_list):
        for vals in vals_list:
            if vals.get('name', 'New') == 'New':
                vals['name'] = self.env['ir.sequence'].next_by_code('wfp.risk.register') or 'New'
        return super().create(vals_list)

    @api.depends('probability_pct', 'estimated_impact')
    def _compute_risk_score(self):
        for rec in self:
            rec.risk_score = round((rec.probability_pct / 100) * rec.estimated_impact, 2)

    def action_mitigate(self):  self.write({'state': 'mitigating'})
    def action_resolve(self):   self.write({'state': 'resolved'})
    def action_accept(self):    self.write({'state': 'accepted'})
    def action_reopen(self):    self.write({'state': 'open'})
