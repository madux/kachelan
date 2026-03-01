# -*- coding: utf-8 -*-
# Training & Development Plan
from odoo import models, fields, api


class WfpTrainingPlan(models.Model):
    _name = 'wfp.training.plan'
    _description = 'Workforce Training & Development Plan'
    _inherit = ['mail.thread', 'mail.activity.mixin']
    _order = 'target_date asc, id desc'
    _rec_name = 'name'

    name = fields.Char(string='Reference', required=True, copy=False, readonly=True, default='New')
    program_name    = fields.Char(string='Training Program', required=True, tracking=True)
    department_id   = fields.Many2one('hr.department', string='Target Department')
    period          = fields.Char(string='Period / Year', required=True)
    training_type   = fields.Selection([
        ('upskill',    'Upskilling'),
        ('reskill',    'Reskilling'),
        ('leadership', 'Leadership Development'),
        ('compliance', 'Compliance / Mandatory'),
        ('onboarding', 'Onboarding'),
        ('technical',  'Technical / Specialist'),
        ('digital',    'Digital Transformation'),
    ], string='Training Type', required=True, default='upskill', tracking=True)

    state = fields.Selection([
        ('draft','Draft'),('approved','Approved'),('in_progress','In Progress'),('completed','Completed'),
    ], default='draft', tracking=True)

    responsible_id  = fields.Many2one('res.users', default=lambda self: self.env.user)
    target_employees= fields.Integer(string='Target No. of Employees', default=0)
    target_date     = fields.Date(string='Target Completion Date')
    duration_days   = fields.Float(string='Duration (Days)', default=0.0)

    currency_id         = fields.Many2one('res.currency', default=lambda self: self.env.company.currency_id)
    budget              = fields.Monetary(string='Training Budget',    currency_field='currency_id')
    actual_cost         = fields.Monetary(string='Actual Cost',        currency_field='currency_id')

    key_competencies    = fields.Text(string='Key Competencies to Develop',
                                      help='Competency gaps this training aims to close')
    expected_outcomes   = fields.Html(string='Expected Outcomes & KPIs')
    provider            = fields.Char(string='Training Provider / Facilitator')
    venue               = fields.Char(string='Venue / Mode',
                                      help='e.g. In-house, External Classroom, E-Learning')
    gap_analysis_id     = fields.Many2one('wfp.gap.analysis', string='Gap Analysis Reference')
    succession_plan_id  = fields.Many2one('wfp.succession.plan', string='Succession Plan Reference')
    notes               = fields.Html(string='Notes')
    company_id          = fields.Many2one('res.company', default=lambda self: self.env.company)

    @api.model_create_multi
    def create(self, vals_list):
        for vals in vals_list:
            if vals.get('name', 'New') == 'New':
                vals['name'] = self.env['ir.sequence'].next_by_code('wfp.training.plan') or 'New'
        return super().create(vals_list)

    def action_approve(self):    self.write({'state': 'approved'})
    def action_progress(self):   self.write({'state': 'in_progress'})
    def action_complete(self):   self.write({'state': 'completed'})
    def action_draft(self):      self.write({'state': 'draft'})
