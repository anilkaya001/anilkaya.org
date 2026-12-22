=== skill | gmm.moment-conditions | Moment conditions
practice: Translate economic restrictions into population orthogonality equations.
diagnostic: whether each moment is implied by the maintained assumptions
risk: sample equations with no defensible population restriction
after: ols.robust-standard-errors, iv2sls.overidentification

=== skill | gmm.gmm-identification | GMM identification
practice: Count parameters and independent informative moments before optimization.
diagnostic: Jacobian rank and local sensitivity of moments
risk: a flat criterion with non-unique parameter values

=== skill | gmm.gmm-criterion | The GMM criterion
practice: Minimize weighted sample-moment violations using a positive-definite matrix.
diagnostic: moment scaling and criterion curvature
risk: an optimizer driven by arbitrary measurement units

=== skill | gmm.iv-as-gmm | IV as GMM
practice: Express instrument exogeneity as E[z u(beta)]=0.
diagnostic: instrument validity and the mapping to 2SLS
risk: an IV estimate disconnected from its identifying moments

=== skill | gmm.efficient-weighting | Efficient GMM weighting
practice: Estimate the inverse covariance of moments and re-optimize.
diagnostic: first-step residuals and conditioning of the weight matrix
risk: unstable efficiency gains from a noisy or singular weight matrix

=== skill | gmm.j-test | The J test
practice: Use over-identifying restrictions to test joint moment compatibility.
diagnostic: degrees of freedom and which moments exceed parameter count
risk: treating non-rejection as proof that every moment is true

=== skill | gmm.gmm-variance | Robust GMM variance
practice: Use the sandwich based on the moment Jacobian and covariance.
diagnostic: derivative rank, dependence structure, and finite-sample scaling
risk: standard errors inconsistent with the estimated weighting and moments
