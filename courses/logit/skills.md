=== skill | logit.lpm-limits | Linear-probability limits
practice: Use the LPM knowingly and diagnose its probability and variance limitations.
diagnostic: predictions outside zero-one and heteroskedastic residuals
risk: treating a linear fit as a globally valid probability model
after: ols.robust-standard-errors

=== skill | logit.binary-links | Logit and probit links
practice: Map a linear index through a monotone CDF into valid probabilities.
diagnostic: link choice, index scale, and tail behavior
risk: comparing raw coefficients across links as if scales matched

=== skill | logit.binary-mle | Binary-response maximum likelihood
practice: Construct Bernoulli likelihood contributions from predicted probabilities.
diagnostic: convergence, separation, and the Hessian
risk: a numerical optimum that is not finite or identified

=== skill | logit.odds-ratios | Odds-ratio interpretation
practice: Exponentiate a logit coefficient and state the conditional comparison.
diagnostic: units of x and the baseline specification
risk: describing an odds ratio as a percentage-point probability effect

=== skill | logit.marginal-effects | Marginal effects
practice: Report probability-scale effects at explicit covariate values or averaged over observations.
diagnostic: evaluation point and nonlinear heterogeneity
risk: one constant effect attributed to every observation

=== skill | logit.classification | Classification performance
practice: Evaluate thresholds with confusion-matrix tradeoffs and threshold-free summaries.
diagnostic: class balance, ROC or precision-recall behavior, and costs
risk: accuracy that hides poor minority-class performance

=== skill | logit.calibration | Probability calibration
practice: Compare predicted risks with observed frequencies.
diagnostic: calibration curves, bins, and proper scoring rules
risk: well-ranked predictions that are systematically overconfident
