=== skill | forecast.series-transformations | Series transformations
practice: Choose levels, logs, differences, or seasonal adjustments for the forecasting target.
diagnostic: units, trend, seasonality, and invertibility
risk: a forecast evaluated on a scale different from the decision target
after: foundations.bootstrap, ols.robust-standard-errors

=== skill | forecast.univariate-stationarity | Univariate stationarity
practice: Distinguish deterministic trend, unit-root persistence, and stationary dynamics.
diagnostic: rolling moments, roots, and unit-root evidence
risk: spurious autocorrelation and unreliable long-horizon forecasts

=== skill | forecast.acf-pacf | ACF and PACF diagnostics
practice: Use correlation patterns as model clues rather than mechanical identification rules.
diagnostic: sampling bands, residual ACF, and plausible alternatives
risk: overconfident order selection from noisy sample spikes

=== skill | forecast.arma | ARMA dynamics
practice: Represent persistent shocks with autoregressive and moving-average terms.
diagnostic: root conditions, innovation definition, and parsimony
risk: noninvertible or unstable dynamics

=== skill | forecast.arima | ARIMA modeling
practice: Difference only as needed, then model remaining serial dependence.
diagnostic: integration order and overdifferencing symptoms
risk: forecasts with avoidable noise from excessive differencing

=== skill | forecast.forecast-diagnostics | Forecast diagnostics
practice: Demand approximately innovation-like residuals and stable parameters.
diagnostic: residual ACF, variance shifts, and structural breaks
risk: a fitted model that leaves predictable information unused

=== skill | forecast.rolling-evaluation | Rolling forecast evaluation
practice: Re-estimate using only information available at each forecast origin.
diagnostic: time ordering, horizon, benchmark, and loss function
risk: look-ahead bias or an evaluation unrelated to the user decision
