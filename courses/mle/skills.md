=== skill | mle.likelihood | Likelihood construction
practice: Build the joint density or mass as a function of parameters for observed data.
diagnostic: support, independence factorization, and constants
risk: an objective that is not the model's likelihood
after: foundations.bootstrap, ols.robust-standard-errors

=== skill | mle.score | Score equations
practice: Differentiate the log-likelihood and interpret zero score at an interior optimum.
diagnostic: gradient magnitude and parameter constraints
risk: declaring convergence while the score remains large

=== skill | mle.information | Information and curvature
practice: Use expected or observed curvature to quantify local precision.
diagnostic: Hessian sign, conditioning, and information equality
risk: standard errors from a flat or wrongly signed objective

=== skill | mle.mle-identification | Likelihood identification
practice: Verify distinct parameter values imply distinct observable distributions.
diagnostic: profile likelihoods and curvature in every parameter direction
risk: multiple parameter combinations fitting identically

=== skill | mle.numerical-optimization | Numerical optimization
practice: Scale parameters, use defensible starts, and verify more than one convergence signal.
diagnostic: gradient, Hessian, bounds, and sensitivity to starts
risk: a local or boundary solution reported as a unique optimum

=== skill | mle.mle-robust-inference | Robust likelihood inference
practice: Use sandwich uncertainty under misspecification while stating the pseudo-true target.
diagnostic: score covariance versus Hessian curvature
risk: model-based precision that assumes a false conditional variance

=== skill | mle.model-comparison | Likelihood model comparison
practice: Match LR tests to nesting and use information criteria for predictive tradeoffs.
diagnostic: nesting, parameter counts, and out-of-sample loss
risk: comparing non-nested models with an invalid reference distribution
