=== skill | did.counterfactual-trend | Counterfactual trends
practice: Define the untreated trajectory that identifies the treatment effect.
diagnostic: pre-treatment paths and comparison-group plausibility
risk: a before-after change contaminated by common shocks
after: ols.robust-standard-errors

=== skill | did.two-by-two-did | The 2x2 DiD estimator
practice: Subtract the control change from the treated change.
diagnostic: all four group-time cell means
risk: mistaking one group's change for the treatment effect

=== skill | did.did-regression | DiD regression
practice: Map the interaction coefficient to the difference-in-differences contrast.
diagnostic: group, time, interaction coding, and omitted categories
risk: an interaction coefficient with an ambiguous baseline

=== skill | did.parallel-trends | Parallel-trends assessment
practice: Use design knowledge and pre-period evidence to defend the identifying assumption.
diagnostic: pre-treatment coefficients, composition, and anticipation
risk: causal claims when treated and control outcomes were already diverging

=== skill | did.event-study | Event-study dynamics
practice: Normalize one pre-period and read leads separately from lags.
diagnostic: reference period, confidence intervals, and pre-trend joint tests
risk: dynamic coefficients misread as independent treatment effects

=== skill | did.staggered-adoption | Staggered treatment timing
practice: Use comparisons that avoid already-treated units as invalid controls.
diagnostic: cohort timing and treatment-effect heterogeneity
risk: negative-weight or contaminated two-way fixed-effect comparisons

=== skill | did.did-inference | DiD inference
practice: Cluster uncertainty at the level where treatment shocks persist.
diagnostic: the assignment level and number of independent clusters
risk: standard errors that treat correlated observations as independent
