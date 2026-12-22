=== skill | var.var-stationarity | VAR stationarity
practice: Transform or model persistent series so the system has a defensible stochastic structure.
diagnostic: roots, trends, and integration properties
risk: spurious dynamics or unstable forecasts
after: ols.robust-standard-errors

=== skill | var.var-lag-selection | VAR lag selection
practice: Balance residual dependence against parameter proliferation.
diagnostic: information criteria and residual autocorrelation
risk: underfit dynamics or an over-parameterized system

=== skill | var.var-estimation | VAR system estimation
practice: Use the same regressor set in each equation and retain the covariance across shocks.
diagnostic: equation alignment and residual covariance
risk: a collection of regressions that loses the system interpretation

=== skill | var.var-stability | VAR stability
practice: Check companion-matrix roots before interpreting long-horizon dynamics.
diagnostic: root moduli and impulse decay
risk: explosive responses presented as stable propagation

=== skill | var.impulse-responses | Impulse-response functions
practice: State the shock normalization and identification ordering.
diagnostic: orthogonalization assumptions and confidence bands
risk: responses attributed to structural shocks without identification

=== skill | var.forecast-error-variance | Forecast-error variance decomposition
practice: Link forecast uncertainty shares to the same identified shocks as the IRF.
diagnostic: horizon, ordering, and shares summing to one
risk: variance shares that change silently with an undocumented ordering

=== skill | var.granger-forecasting | Granger causality and forecasting
practice: Separate predictive content from structural causality and evaluate out of sample.
diagnostic: joint lag tests and rolling forecast loss
risk: causal language or in-sample fit mistaken for forecast value
