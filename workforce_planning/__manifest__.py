# -*- coding: utf-8 -*-
{
    'name': 'Workforce Planning main',
    'version': '19.0.1.0.0',
    'category': 'Human Resources',
    'summary': 'Strategic Workforce Planning — Demand Forecasting, Gap Analysis, Succession, Budgeting & Analytics',
    'description': """
Workforce Planning Module for Odoo 19
======================================
A comprehensive strategic workforce planning solution covering:

  * Demand Forecasting       — Predict future workforce needs
  * Supply Analysis          — Assess current workforce capacity
  * Gap Analysis             — Compare demand vs supply
  * Recruitment Planning     — Talent acquisition strategies
  * Training & Development   — Upskilling and reskilling plans
  * Succession Planning      — Future leaders pipeline
  * Workforce Budgeting      — Payroll, benefits, training costs
  * Performance Monitoring   — Productivity and utilization tracking
  * Risk Management          — Identify and mitigate workforce risks
  * Analytics & Reporting    — Data-driven decision making
    """,
    'author': 'Your Organisation',
    'website': '',
    'license': 'LGPL-3',
    'depends': [
        'base',
        'hr',
        # 'hr_contract',
        'mail',
        'web',
    ],
    'data': [
        # Security
        'security/workforce_planning_security.xml',
        'security/ir.model.access.csv',

        # Data (sequences, config)
        'data/workforce_planning_sequence.xml',
        'data/workforce_planning_data.xml',

        # Views — in dependency order
        'views/wfp_supply_analysis_views.xml',
        'views/wfp_demand_forecast_views.xml',
        'views/wfp_gap_analysis_views.xml',
        'views/wfp_recruitment_plan_views.xml',
        'views/wfp_training_plan_views.xml',
        'views/wfp_succession_plan_views.xml',
        'views/wfp_budget_plan_views.xml',
        'views/wfp_performance_monitor_views.xml',
        'views/wfp_risk_register_views.xml',
        'views/wfp_dashboard_views.xml',
        'views/wfp_menu_views.xml',

        # Reports
        'report/wfp_report_templates.xml',
        'report/wfp_report_actions.xml',
    ],
    'assets': {
        'web.assets_backend': [
            'workforce_planning/static/src/css/wfp_dashboard.css',
        ],
    },
    'demo': [],
    'installable': True,
    'application': True,
    'auto_install': False,
    'images': ['static/description/icon.png'],
}
