=== skill | iv2sls.endogeneity | Endogeneity diagnosis
practice: Trace why a regressor is correlated with the structural error.
diagnostic: omitted variables, simultaneity, and measurement error
risk: treating a predictive relationship as an exogenous source of variation
after: ols.robust-standard-errors

=== skill | iv2sls.instrument-relevance | Instrument relevance
practice: Show that the instrument moves the endogenous regressor conditionally.
diagnostic: the first-stage coefficient and partial first-stage strength
risk: an instrument that contributes too little identifying variation

=== skill | iv2sls.exclusion-restriction | The exclusion restriction
practice: Defend why the instrument affects the outcome only through treatment.
diagnostic: institutional pathways and possible direct effects
risk: a strong first stage paired with an invalid causal channel

=== skill | iv2sls.first-stage | First-stage design
practice: Specify the endogenous variable on instruments and all included exogenous controls.
diagnostic: alignment of controls across both stages
risk: a generated regressor that does not represent the intended projection

=== skill | iv2sls.two-stage-least-squares | Two-stage least squares
practice: Estimate both stages with one coherent IV procedure and IV-standard errors.
diagnostic: the instrument set, endogenous regressors, and reported covariance
risk: manual second-stage inference that ignores first-stage estimation

=== skill | iv2sls.weak-instrument-diagnostics | Weak-instrument diagnostics
practice: Assess identification strength before interpreting 2SLS.
diagnostic: first-stage F-type evidence and weak-IV-robust alternatives
risk: biased and non-normal IV estimates from weak instruments

=== skill | iv2sls.overidentification | Over-identification diagnostics
practice: Use extra moments as a joint diagnostic, not proof of validity.
diagnostic: the J statistic and which exclusion restrictions are jointly tested
risk: accepting every instrument because a test fails to reject
