=== skill | panel.panel-structure | Panel-data structure
practice: Index observations by entity and time and preserve repeated-measure dependence.
diagnostic: balance, missingness, and within-versus-between variation
risk: standard errors and estimands that ignore the panel structure
after: ols.robust-standard-errors

=== skill | panel.pooled-bias | Pooled-OLS bias
practice: Ask whether time-invariant entity effects correlate with regressors.
diagnostic: between-entity association and omitted heterogeneity
risk: a pooled slope driven by permanent entity differences

=== skill | panel.within-estimator | The within estimator
practice: Demean by entity to identify slopes from within-entity changes.
diagnostic: remaining within variation and absorbed variables
risk: trying to estimate time-invariant effects after demeaning

=== skill | panel.fe-inference | Fixed-effects inference
practice: Cluster or otherwise model serial dependence within entities.
diagnostic: within-entity residual correlation and cluster count
risk: precise-looking FE estimates with naive iid errors

=== skill | panel.random-effects | Random-effects assumptions
practice: Use RE only when entity effects are conditionally uncorrelated with regressors.
diagnostic: the correlation between effects and covariate histories
risk: efficient but inconsistent RE estimates

=== skill | panel.hausman | Hausman comparison
practice: Interpret FE-versus-RE differences as evidence about the orthogonality restriction.
diagnostic: coefficient alignment and covariance of the difference
risk: choosing RE solely because its standard errors are smaller

=== skill | panel.dynamic-panel | Dynamic-panel identification
practice: Account for the dependence created by lagged outcomes and transformed errors.
diagnostic: instrument depth, persistence, and serial-correlation tests
risk: Nickell bias or instrument proliferation
