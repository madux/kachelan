# -*- coding: utf-8 -*-
from odoo import models, fields, api
from odoo.exceptions import ValidationError


class WfpSupplyAnalysis(models.Model):
    _name = 'wfp.supply.analysis'
    _description = 'Workforce Supply Analysis'
    _inherit = ['mail.thread', 'mail.activity.mixin']
    _order = 'date desc, id desc'
    _rec_name = 'name'

    # ── Identity ──────────────────────────────────────────────────────────────
    name = fields.Char(
        string='Reference',
        required=True,
        copy=False,
        readonly=True,
        default='New',
    )
    department_id = fields.Many2one(
        'hr.department',
        string='Department',
        tracking=True,
    )
    date = fields.Date(
        string='Analysis Date',
        required=True,
        default=fields.Date.today,
        tracking=True,
    )
    period = fields.Char(
        string='Period / Year',
        required=True,
        help='e.g. 2026 or Q1 2026',
        tracking=True,
    )
    state = fields.Selection([
        ('draft',     'Draft'),
        ('confirmed', 'Confirmed'),
        ('approved',  'Approved'),
    ], default='draft', string='Status', tracking=True)

    responsible_id = fields.Many2one(
        'res.users',
        string='Responsible',
        default=lambda self: self.env.user,
        tracking=True,
    )

    # ── Headcount ─────────────────────────────────────────────────────────────
    total_headcount = fields.Integer(
        string='Total Headcount',
        required=True,
        default=0,
        tracking=True,
    )
    permanent_staff   = fields.Integer(string='Permanent Staff',   default=0)
    contract_staff    = fields.Integer(string='Contract / Temporary Staff', default=0)
    casual_staff      = fields.Integer(string='Casual / Part-time Staff',   default=0)
    vacancies         = fields.Integer(string='Current Vacancies', default=0)

    # ── Age Distribution ──────────────────────────────────────────────────────
    pct_under_30  = fields.Float(string='Under 30 (%)',  default=0.0, digits=(5,2))
    pct_30_to_40  = fields.Float(string='30 – 40 (%)',   default=0.0, digits=(5,2))
    pct_40_to_50  = fields.Float(string='40 – 50 (%)',   default=0.0, digits=(5,2))
    pct_over_50   = fields.Float(string='Over 50 (%)',   default=0.0, digits=(5,2))
    avg_age       = fields.Float(string='Average Age',   default=0.0, digits=(5,1))
    retirement_risk_count = fields.Integer(
        string='Retirement-at-Risk (≥55)',
        help='Number of employees aged 55 or above',
        default=0,
    )

    # ── Gender Breakdown ──────────────────────────────────────────────────────
    male_count    = fields.Integer(string='Male',   default=0)
    female_count  = fields.Integer(string='Female', default=0)

    pct_male = fields.Float(
        string='Male (%)',
        compute='_compute_gender_pct',
        store=True,
        digits=(5,1),
    )
    pct_female = fields.Float(
        string='Female (%)',
        compute='_compute_gender_pct',
        store=True,
        digits=(5,1),
    )

    # ── Experience & Qualifications ───────────────────────────────────────────
    avg_experience_years = fields.Float(string='Avg Experience (Years)', default=0.0, digits=(5,1))
    pct_degree_qualified = fields.Float(string='Degree Qualified (%)',   default=0.0, digits=(5,2))
    pct_professional_cert= fields.Float(string='Professional Cert. (%)', default=0.0, digits=(5,2))

    # ── Performance Levels ────────────────────────────────────────────────────
    pct_high_performers  = fields.Float(string='High Performers (%)',   default=0.0, digits=(5,2))
    pct_meets_expectation= fields.Float(string='Meets Expectation (%)' ,default=0.0, digits=(5,2))
    pct_below_expectation= fields.Float(string='Below Expectation (%)', default=0.0, digits=(5,2))

    # ── Skills Inventory Lines ────────────────────────────────────────────────
    skill_line_ids = fields.One2many(
        'wfp.supply.skill.line',
        'supply_id',
        string='Skills Inventory',
    )

    # ── Notes ─────────────────────────────────────────────────────────────────
    notes = fields.Html(
        string='Analysis Notes',
        help='Key findings, observations and recommendations from this supply analysis',
    )

    # ── Computed ──────────────────────────────────────────────────────────────
    total_gender = fields.Integer(
        string='Total (Gender)',
        compute='_compute_gender_pct',
        store=True,
    )

    company_id = fields.Many2one(
        'res.company',
        string='Company',
        default=lambda self: self.env.company,
        required=True,
    )

    # ── Sequences ─────────────────────────────────────────────────────────────
    @api.model_create_multi
    def create(self, vals_list):
        for vals in vals_list:
            if vals.get('name', 'New') == 'New':
                vals['name'] = self.env['ir.sequence'].next_by_code('wfp.supply.analysis') or 'New'
        return super().create(vals_list)

    @api.depends('male_count', 'female_count')
    def _compute_gender_pct(self):
        for rec in self:
            total = (rec.male_count or 0) + (rec.female_count or 0)
            rec.total_gender = total
            rec.pct_male   = round((rec.male_count   / total * 100), 1) if total else 0.0
            rec.pct_female = round((rec.female_count / total * 100), 1) if total else 0.0

    @api.constrains('pct_under_30', 'pct_30_to_40', 'pct_40_to_50', 'pct_over_50')
    def _check_age_pct(self):
        for rec in self:
            total = rec.pct_under_30 + rec.pct_30_to_40 + rec.pct_40_to_50 + rec.pct_over_50
            if total and abs(total - 100.0) > 1.0:
                raise ValidationError(
                    'Age distribution percentages must sum to 100%%. Current total: %.1f%%' % total
                )

    # ── State transitions ─────────────────────────────────────────────────────
    def action_confirm(self):
        self.write({'state': 'confirmed'})

    def action_approve(self):
        self.write({'state': 'approved'})

    def action_reset_draft(self):
        self.write({'state': 'draft'})


class WfpSupplySkillLine(models.Model):
    _name = 'wfp.supply.skill.line'
    _description = 'Workforce Supply — Skill Inventory Line'
    _order = 'skill_category, skill_name'

    supply_id = fields.Many2one(
        'wfp.supply.analysis',
        string='Supply Analysis',
        required=True,
        ondelete='cascade',
    )
    skill_name     = fields.Char(string='Skill / Competency', required=True)
    skill_category = fields.Selection([
        ('technical',      'Technical'),
        ('leadership',     'Leadership'),
        ('functional',     'Functional'),
        ('digital',        'Digital / IT'),
        ('soft_skill',     'Soft Skills'),
        ('compliance',     'Compliance / Legal'),
    ], string='Category', required=True, default='technical')

    employee_count   = fields.Integer(string='Staff with Skill', default=0)
    proficiency_level= fields.Selection([
        ('basic',       'Basic'),
        ('intermediate','Intermediate'),
        ('advanced',    'Advanced'),
        ('expert',      'Expert'),
    ], string='Avg Proficiency', default='intermediate')

    demand_count      = fields.Integer(string='Positions Requiring Skill', default=0)
    gap               = fields.Integer(
        string='Gap',
        compute='_compute_gap',
        store=True,
    )
    notes = fields.Char(string='Notes')

    @api.depends('employee_count', 'demand_count')
    def _compute_gap(self):
        for line in self:
            line.gap = (line.demand_count or 0) - (line.employee_count or 0)
