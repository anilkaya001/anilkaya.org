=== skill | coint.unit-roots | Unit-root testing
practice: Specify deterministic terms and interpret tests with their low-power limitations.
diagnostic: trend specification, lag length, and complementary evidence
risk: classifying persistence from one test statistic alone
after: forecast.rolling-evaluation, var.granger-forecasting

=== skill | coint.spurious-regression | Spurious regression
practice: Treat high R-squared among unrelated persistent levels as a warning.
diagnostic: residual persistence and integration orders
risk: significant level regressions created by shared stochastic trends

=== skill | coint.engle-granger | Engle-Granger cointegration
practice: Estimate a long-run relation and test whether its residual is stationary with correct critical values.
diagnostic: residual-based unit-root evidence and normalization
risk: using ordinary unit-root critical values on estimated residuals

=== skill | coint.johansen | Johansen rank analysis
practice: Determine cointegration rank in a system before interpreting vectors.
diagnostic: deterministic specification, lag order, trace and maximum-eigenvalue tests
risk: selecting a rank without matching the system specification

=== skill | coint.vecm | Vector error correction
practice: Combine long-run equilibrium errors with short-run changes.
diagnostic: adjustment coefficients, cointegrating vectors, and stability
risk: calling every adjustment coefficient a causal response

=== skill | coint.kalman-filter | Kalman filtering
practice: Update a latent-state estimate by balancing prior and measurement uncertainty.
diagnostic: innovation, Kalman gain, and covariance recursion
risk: a state estimate that ignores signal-to-noise information

=== skill | coint.nowcasting | Nowcasting with state space
practice: Align mixed-frequency releases and update estimates only when new information arrives.
diagnostic: release calendar, ragged edge, and real-time vintages
risk: look-ahead bias from revised or not-yet-released observations
