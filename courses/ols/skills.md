=== skill | ols.least-squares-geometry | Least-squares geometry
practice: Compare fitted and observed outcomes through squared residuals.
diagnostic: the residual pattern and sum of squared errors
risk: a line that is visually plausible but not the least-squares projection

=== skill | ols.coefficient-interpretation | Coefficient interpretation
practice: Interpret a slope conditionally and in the units of the variables.
diagnostic: units, conditioning variables, and the comparison being made
risk: a causal or percentage interpretation that the specification does not support

=== skill | ols.matrix-estimator | The matrix OLS estimator
practice: Use the rank condition before applying (X'X)^-1X'y.
diagnostic: the dimensions and rank of the design matrix
risk: an unidentified coefficient caused by perfect collinearity

=== skill | ols.sampling-uncertainty | Sampling uncertainty
practice: Treat an estimate as a random quantity across repeated samples.
diagnostic: the estimator's sampling distribution and standard error
risk: confusing the fitted coefficient with a population constant known without error

=== skill | ols.t-inference | t inference
practice: Construct tests and intervals from an estimate, null value, and valid standard error.
diagnostic: the reference distribution, degrees of freedom, and test direction
risk: a p-value or interval based on the wrong uncertainty estimate

=== skill | ols.gauss-markov | Gauss-Markov conditions
practice: Separate unbiasedness assumptions from the homoskedastic efficiency condition.
diagnostic: linearity, exogeneity, rank, and the error-variance structure
risk: claiming BLUE or unbiasedness without the assumptions that deliver it

=== skill | ols.robust-standard-errors | Robust standard errors
practice: Keep OLS coefficients but replace homoskedastic uncertainty when variance changes with x.
diagnostic: residual scale across fitted values and leverage
risk: valid-looking t statistics built from classical standard errors although the variance changes
