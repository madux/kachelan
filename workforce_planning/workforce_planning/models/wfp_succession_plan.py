# -*- coding: utf-8 -*-
from odoo import models, fields, api


class WfpSuccessionPlan(models.Model):
    _name = 'wfp.succession.plan'
    _description = 'Workforce Succession Planning'
    _inherit = ['mail.thread', 'mail.activity.mixin']
    _order = 'role_criticality desc, id desc'
    _rec_name = 'name'

    name = fields.Char(string='Reference', required=True, copy=False, readonly=True, default='New')
    title           = fields.Char(string='Plan Title', required=True, tracking=True)
    department_id   = fields.Many2one('hr.department', string='Department', tracking=True)
    period          = fields.Char(string='Planning Period', required=True)
    state = fields.Selection([
        ('draft','Draft'),('active','Active'),('under_review','Under Review'),('completed','Completed'),
    ], default='draft', tracking=True)

    responsible_id  = fields.Many2one('res.users', string='HR Responsible', default=lambda self: self.env.user)

    # ── Role Being Planned ────────────────────────────────────────────────────
    critical_role   = fields.Char(string='Critical Position / Role', required=True, tracking=True)
    job_id          = fields.Many2one('hr.job', string='Job Position')
    role_criticality= fields.Selection([
        ('executive',      'Executive / C-Suite'),
        ('critical',       'Critical Operational'),
        ('hard_to_fill',   'Hard-to-Fill Technical'),
        ('senior_mgmt',    'Senior Management'),
    ], string='Role Criticality', required=True, default='critical', tracking=True)

    incumbent_id    = fields.Many2one('hr.employee', string='Current Incumbent', tracking=True)
    expected_vacancy_date = fields.Date(string='Expected Vacancy Date',
                                        help='Estimated date of retirement, transfer or promotion')

    # ── Succession Lines (Candidates) ─────────────────────────────────────────
    candidate_line_ids = fields.One2many(
        'wfp.succession.candidate.line',
        'plan_id',
        string='Succession Candidates',
    )

    # ── Risk ──────────────────────────────────────────────────────────────────
    succession_risk = fields.Selection([
        ('high',   'High — No ready successor'),
        ('medium', 'Medium — Successor needs development'),
        ('low',    'Low — Ready successor identified'),
    ], string='Succession Risk', compute='_compute_succession_risk', store=True)

    # ── Development ───────────────────────────────────────────────────────────
    development_plan    = fields.Html(string='Development Plan',
                                      help='Actions to prepare successors for the role')
    training_plan_id    = fields.Many2one('wfp.training.plan', string='Linked Training Plan')
    competency_profile  = fields.Html(string='Competency Profile',
                                      help='Required competencies, experience and qualifications')
    notes               = fields.Html(string='Notes')
    company_id          = fields.Many2one('res.company', default=lambda self: self.env.company)

    @api.model_create_multi
    def create(self, vals_list):
        for vals in vals_list:
            if vals.get('name', 'New') == 'New':
                vals['name'] = self.env['ir.sequence'].next_by_code('wfp.succession.plan') or 'New'
        return super().create(vals_list)

    @api.depends('candidate_line_ids.readiness')
    def _compute_succession_risk(self):
        for rec in self:
            lines = rec.candidate_line_ids
            if not lines:
                rec.succession_risk = 'high'
            elif any(l.readiness == 'ready_now' for l in lines):
                rec.succession_risk = 'low'
            else:
                rec.succession_risk = 'medium'

    def action_activate(self):  self.write({'state': 'active'})
    def action_review(self):    self.write({'state': 'under_review'})
    def action_complete(self):  self.write({'state': 'completed'})
    def action_draft(self):     self.write({'state': 'draft'})


class WfpSuccessionCandidateLine(models.Model):
    _name = 'wfp.succession.candidate.line'
    _description = 'Succession Plan — Candidate Line'
    _order = 'priority, employee_id'

    plan_id         = fields.Many2one('wfp.succession.plan', required=True, ondelete='cascade')
    priority        = fields.Integer(string='Rank', default=1, help='1 = Primary successor')
    employee_id     = fields.Many2one('hr.employee', string='Candidate', required=True)
    current_job_id  = fields.Many2one('hr.job', string='Current Role',
                                      related='employee_id.job_id', readonly=True)
    readiness       = fields.Selection([
        ('ready_now',   'Ready Now'),
        ('1_2_years',   '1 – 2 Years'),
        ('3_5_years',   '3 – 5 Years'),
        ('needs_dev',   'Needs Significant Development'),
    ], string='Readiness Level', required=True, default='1_2_years')

    key_strengths   = fields.Text(string='Key Strengths')
    development_gaps= fields.Text(string='Development Gaps')
    development_actions = fields.Text(string='Development Actions')
    notes           = fields.Char(string='Notes')
