=== skill | financial.returns | Return measurement
practice: Use a return definition aligned with compounding, horizon, and portfolio operations.
diagnostic: prices, dividends, frequency, and simple-versus-log conversion
risk: mixing return conventions or ignoring corporate actions
after: mle.model-comparison, forecast.rolling-evaluation, gmm.gmm-variance

=== skill | financial.volatility-clustering | Volatility clustering
practice: Model time-varying conditional variance rather than only unconditional dispersion.
diagnostic: squared-return dependence and regime changes
risk: risk estimates that assume constant variance through turbulent periods

=== skill | financial.garch | ARCH and GARCH
practice: Enforce positive variance and assess persistence of volatility shocks.
diagnostic: parameter constraints, standardized residuals, and alpha-plus-beta
risk: negative or near-integrated conditional-variance forecasts

=== skill | financial.value-at-risk | Value at Risk
practice: State horizon and tail probability and estimate the corresponding loss quantile.
diagnostic: coverage rate, distributional assumption, and rolling exceptions
risk: a VaR number without a horizon, probability, or validation

=== skill | financial.expected-shortfall | Expected Shortfall
practice: Average losses beyond the VaR threshold and evaluate tail-model sensitivity.
diagnostic: tail sample size and joint VaR-ES behavior
risk: tail severity hidden by a quantile-only risk measure

=== skill | financial.factor-models | Factor regressions
practice: Estimate exposures and alpha with returns and factors aligned in frequency and units.
diagnostic: factor definitions, excess-return construction, and residual diagnostics
risk: apparent alpha caused by omitted factors or unit mismatch

=== skill | financial.risk-backtesting | Risk and factor backtesting
practice: Evaluate models on held-out periods with predeclared diagnostics.
diagnostic: exception independence, rolling windows, turnover, and benchmark loss
risk: in-sample fit presented as evidence of deployable risk performance
