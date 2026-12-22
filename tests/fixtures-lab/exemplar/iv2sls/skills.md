=== skill | iv2sls.weak-instrument-diagnostics | Weak-instrument diagnostics
practice: Report the effective first-stage F with the controls in, and read one over F as the share of the OLS bias that may remain.
diagnostic: the first-stage F of the excluded instruments, measured with the errors the data have
risk: a precise-looking 2SLS interval centred near the OLS estimate

--- v1
A first stage with 40 valid instruments has F = 1.8, and 2SLS sits close to OLS. What do you do first?

- [ ] Report 2SLS, since the two estimates support each other. :: With F at 1.8 more than half of the OLS bias may still be in 2SLS.
- [x] Keep the one or two instruments with real strength and report an Anderson–Rubin set. :: Fewer, stronger instruments and a set that does not need the first stage.
- [ ] Add more instruments until the standard error shrinks. :: The standard error shrinks around the wrong centre.
- [ ] Drop the controls to raise F. :: That changes the question, and it may break the exclusion the instruments rely on.
hint: One over 1.8 is 0.56.
explain: Many faint instruments pull 2SLS towards OLS. Strength, not number, is what helps.

--- v2
The ordinary first-stage F is 24. The effective F, with errors clustered by school, is 6. Which one describes the strength of the instrument here?

- [ ] The ordinary one, because it is what the 10 rule was written for. :: That rule assumes errors of constant variance, which clusters break.
- [x] The effective one, because it uses the errors these data have. :: It rescales the first stage by its true noise.
- [ ] Their average, 15. :: The two answer different questions and do not average.
- [ ] Neither, because F says nothing about bias. :: One over the effective F still approximates the share of bias left.
hint: Pupils in one school share shocks.
explain: Clustered errors carry less information than their number suggests, and the ordinary F does not know it.

--- v3
"We tried seven instruments and kept the one with F above 10, so weak instruments are not a concern." What is wrong?

- [x] Choosing by F keeps the lucky first stage, and luck is the noise that biases. :: Selection on F makes the problem worse and hides it.
- [ ] Ten is too low; the rule should be 20. :: A higher bar chosen after looking has the same flaw.
- [ ] Seven instruments are too few. :: The number is not the trouble; choosing among them by their result is.
- [ ] Nothing: F above 10 is what the rule asks. :: The rule is for an instrument chosen before the data were seen.
hint: What did the six rejected instruments have in common?
explain: An F that was searched for is not the F of a design. Decide the instrument first and report what it gives.

=== skill | iv2sls.first-stage-strength | The concentration parameter
practice: Think of instruments as signal over noise, and compare that ratio with the number of instruments.
diagnostic: what the instruments explain of the regressor, over the variance they leave, for each instrument used
risk: spending many instruments on very little movement

--- v1
Two designs explain the same share of x: one with 1 instrument, one with 30. Which do you prefer for 2SLS?

- [x] The one with a single instrument. :: The same movement divided by one instrument gives thirty times the strength for each.
- [ ] The one with thirty, because more moments are always better. :: More moments help only when each brings movement of its own.
- [ ] Either: only the total explained matters. :: Bias depends on the movement per instrument.
- [ ] Neither can be used without a test of over-identification. :: That test speaks about validity, not strength.
hint: The bias left is one over (1 + μ²/l).
explain: Strength is shared out among the instruments. Thirty hands on one lever do not push thirty times.

--- v2
The strength μ² is 90 with 9 instruments. About what share of the OLS bias may 2SLS keep?

- [ ] About 1 % :: That would need a strength of about 900.
- [x] About 9 % :: One over (1 + 90/9) is 1/11.
- [ ] About 50 % :: That would need a strength equal to the number of instruments.
- [ ] None, because the instruments are valid :: Validity removes the bias only in the limit of a strong first stage.
hint: Divide the strength by the number of instruments first.
explain: One over (1 + 10) is 0.09.

--- v3
"Our sample doubled when we added a second census, and so did the number of instruments. The first stage is now twice as reliable." What is wrong?

- [x] Strength and number both doubled, so the strength per instrument, and the bias, stayed. :: The ratio decides.
- [ ] A census is not a random sample. :: True or not, it does not bear on the claim.
- [ ] Doubling the sample halves the standard error. :: It divides it by about 1.4, and the claim is about bias.
- [ ] Nothing: more data and more instruments both help. :: Here they cancel.
hint: What happens to μ²/l when both double?
explain: The bias depends on μ²/l. Data help only when the instruments do not multiply with them.

=== skill | iv2sls.anderson-rubin | Anderson–Rubin inference
practice: Print the Anderson–Rubin set beside the 2SLS interval in every table, whatever the first stage.
diagnostic: the shape of the set: an interval, all but a gap, the whole line, or empty
risk: a finite interval where the data put no bound on the effect

--- v1
You have one instrument with an F of 3. What do you print as the 95 % statement about the effect?

- [ ] 2SLS plus and minus 1.96 standard errors :: It assumes a normal estimate, which an F of 3 does not give.
- [x] The Anderson–Rubin set, even if it has no end :: It covers the truth in 95 % of samples at any strength.
- [ ] The OLS interval, since the instrument is weak :: OLS has the bias you set out to remove.
- [ ] Nothing, because the design has failed :: A set without a bound is a finding about the design, and readers need it.
hint: Which statement does not use the first stage?
explain: The Anderson–Rubin set is honest at any strength. If it is wide, the design is uninformative, and that is the news.

--- v2
Three instruments give an empty Anderson–Rubin set. Where do you look?

- [ ] At the sample size, which must be too small :: A small sample gives a wide set, not an empty one.
- [x] At the instruments: no single effect leaves all three unrelated to the rest :: One may reach y by its own road, or they may move different people.
- [ ] At the grid of values, which must be too coarse :: With the closed form there is no grid, and the set is still empty.
- [ ] At the first stage, which must be weak :: Weakness makes the set longer, not empty.
hint: What is being tested together with the value of the effect?
explain: The test asks at once whether the value is right and whether the instruments are valid. Empty means that the two cannot both hold.

--- v3
"The Anderson–Rubin set is −∞ to ∞, so there is a bug in the code." What is wrong with that sentence?

- [x] An unbounded set is correct when the first stage fails its own 5 % test. :: The set is an interval exactly when the first stage passes it.
- [ ] The set must be computed with a finer grid. :: No grid makes it finite if the first stage fails.
- [ ] The code should report the 2SLS interval in that case. :: That would replace an honest answer with a false one.
- [ ] Nothing; confidence sets are always finite. :: For effects that may be unidentified, a valid set cannot always be finite.
hint: Look at the first-stage F.
explain: The set is finite exactly when the first stage is significant. An endless set says that the instruments carry no news.
