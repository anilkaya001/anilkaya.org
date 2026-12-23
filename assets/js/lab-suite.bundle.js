
;
(() => {
  "use strict";
  const topics = [
    {"id":"ols","slug":"ordinary-least-squares","num":"01","title":"Ordinary Least Squares","shortTitle":"OLS","level":"Beginner","stages":53,"modules":7,"ways":"1212133315445546766678888997888aaab2aababbcccccdddcdd","times":"a9633c943ca6344c9435b7ccebb3448b6bbace3458b59bd783649","blurb":"The line of best fit, how it’s computed, inference, and the assumptions behind it.","tags":["regression","inference","foundations","robust errors","controls","quantile regression"],"prerequisites":[],"outcomes":["Draw the least-squares line by hand, and say which observations it rests on","Read a 95 % interval for what it promises, and for nothing more","Tell a failed assumption that moves the slope from one that only spoils its error","Find the independent pieces of a data set, and choose robust, clustered or long-memory errors by them","Say what a control takes away, when it creates bias, and how strong a hidden cause would have to be","Fit lines at other places than the average, and say what they do not say about persons"]},
    {"id":"iv2sls","slug":"instrumental-variables-2sls","num":"02","title":"Instrumental Variables & 2SLS","shortTitle":"IV & 2SLS","level":"Intermediate","stages":64,"modules":7,"ways":"111111233324335555455517117171768998668996abaabbaabbaccccdddccdd","times":"9997348ab7442499b74433aaa8b445496bcc833247c79d99c34589baea884458","blurb":"When OLS is biased by endogeneity, and how an instrument plus 2SLS rescues it.","tags":["causal inference","endogeneity","weak instruments","compliers","shift-share"],"prerequisites":["ols"],"outcomes":["Say why a regression follows whatever moved x, and which way that bends the slope","Argue for an instrument in three sentences, and print how large a leak the result can bear","Compute 2SLS from two tables of means, and get its standard error right","Report an honest set when the instrument is weak","Name the people whose effect you found, and those about whom you know nothing","Read a judge design or a shift-share design, and count its experiments"]},
    {"id":"did","slug":"difference-in-differences","num":"03","title":"Difference-in-Differences","shortTitle":"DiD","level":"Intermediate","stages":63,"modules":7,"ways":"122211377737344444444555555556888996896a5abbbff5aafa44ccdde4cec","times":"8997328ca7443cc984435ccb8444596bb9c352798cad79645548a6bbbeb4538","blurb":"Treatment effects from before/after × treated/control, parallel trends, event studies.","tags":["causal inference","policy","panel"],"prerequisites":["ols"],"outcomes":["Say whose change an estimate borrows, and argue from the decision behind the law why it may be borrowed","Get the double difference and an honest standard error from one number a place, even with one place treated","Read an event study by its shape, and say what its quiet past can and cannot prove","Take a two-way regression with several dates apart, and put clean comparisons in its place","Print how much violation of parallel trends a result survives"]},
    {"id":"var","slug":"vector-autoregression","num":"04","title":"Vector Autoregression (VAR)","shortTitle":"VAR","level":"Advanced","stages":61,"modules":7,"ways":"11343412242233556556557777777788888988988aaaaabaaabcccdcdccdd","times":"99a7344a9c7432aca63442ac8c332497cccea43489a8bcc4458a8cbcb5448","blurb":"Joint dynamics of several series: estimation, impulse responses, Granger causality.","tags":["time series","forecasting","macro"],"prerequisites":["ols"],"outcomes":["Estimate and select a VAR","Interpret impulse responses and FEVD","Test predictive content and build forecasts","Name a shock in four ways, and say what all of them agree on","Hold a system against local projections, with errors you can trust","Tame a large system with invented quarters, and race it against a naive rule"]},
    {"id":"panel","slug":"panel-fixed-random-effects","num":"05","title":"Panel Data: Fixed & Random Effects","shortTitle":"Panel FE & RE","level":"Advanced","stages":61,"modules":7,"ways":"1111212222223333433375566665658899988899aa77baaab7cccddddcccd","times":"789343687643888744233999a744439699c94457a6ad9c3359a6d9a9d4369","blurb":"Unobserved heterogeneity, pooled-OLS bias, the within estimator, FE vs RE.","tags":["panel","causal inference","heterogeneity","clustered errors","dynamic panels","common shocks"],"prerequisites":["ols"],"outcomes":["Tell the comparison between units from the comparison inside them, and say how a pooled slope mixes the two","Say who still speaks after the unit averages are gone, and what subtraction does to a reading error","Decide how much of each average may stay, with one extra column instead of a test and a choice","Find the level at which errors must be clustered, and the case in which they must not","Estimate a memory from the unit’s own past, and count the instruments before believing a test","See when a common shock hits everybody differently, and fill an empty cell of a panel with an error you have measured"]},
    {"id":"logit","slug":"logit-probit","num":"06","title":"Logit & Probit (Binary Outcomes)","shortTitle":"Logit & Probit","level":"Intermediate","stages":65,"modules":7,"ways":"1111111233223224455444556666666688999889889aaabbbbbaacc7dd67c6dc7","times":"9bb8443abc74433abc744445abc84443ab6beb43438b6dcee4549a6abaae34348","blurb":"Yes or no, one of many, or bare market shares: what an odds ratio says, what a verdict forgets, how tastes differ, and when a chance can be trusted.","tags":["binary outcomes","odds ratios","classification","discrete choice","demand estimation","calibration"],"prerequisites":["ols"],"outcomes":["Say what a straight line through yes and no gets wrong, and what its slope is an average of","Turn an odds ratio into two chances, and say why it moves when nothing about the effect has changed","Judge a verdict by its costs, a ranking by its ceiling and a chance by what happens","Model a choice among many, with nests for relatives and with tastes that differ","Recover what every product is worth from bare market shares","Handle a coefficient that runs away, and count yeses instead of worrying about rare events"]},
    {"id":"gmm","slug":"generalized-method-of-moments","num":"07","title":"Generalized Method of Moments (GMM)","shortTitle":"GMM","level":"Advanced","stages":64,"modules":7,"ways":"1212121234343434565656565777777778999989899abbaabaabaaccdccccccd","times":"9ab744349a997443afaa74435cba7444396bcea454897bbcda443897adae3338","blurb":"Say what is zero on average, and let the data solve it: instruments, the J test, efficient weights, weak identification, pricing kernels and simulated moments.","tags":["estimation theory","moments","instruments","weak identification","asset pricing","simulation"],"prerequisites":["ols","iv2sls"],"outcomes":["Turn a belief into a sentence that is zero on average, and let the data solve it","Print who holds the votes when several instruments answer one question","Read J for what it hears, and name the wrongs it never will","Choose the weights, and know what it costs to learn them from the same data","Report an honest set when the valley has a wall on one side only","Judge a pricing model by its kernel, and a simulated one by the moments it was not told"]},
    {"id":"foundations","slug":"statistical-foundations-simulation-asymptotics","num":"08","title":"Statistical Foundations, Simulation & Asymptotics","shortTitle":"Foundations","level":"Beginner","stages":52,"modules":7,"ways":"112122222233555555444343467677768899988899aabaaaabaa","times":"d69b66c6ab75d69b75d6ab863c7cc863a6bcc93447a6acca3427","blurb":"A number computed from data is one draw from a distribution nobody sees. How to picture it, draw it again, test it honestly, and find who holds it up.","tags":["probability","sampling","bootstrap","many tests","influence functions"],"prerequisites":[],"outcomes":["Turn a positive test or a winning record into the chance and the gain that count","Say how many independent observations a sample is worth, and who is missing from it","Compare two recipes by how far they miss, and see why the better one may be biased","Judge whether a sample is large enough, on each side of the interval","Draw the samples you did not get, and know where the bootstrap fails","Keep a promise over many tests, and see what a weak study exaggerates","Put a standard error on any smooth estimate, and name the observations that hold it up"]},
    {"id":"mle","slug":"maximum-likelihood-numerical-econometrics","num":"09","title":"Maximum Likelihood & Numerical Econometrics","shortTitle":"MLE","level":"Intermediate","stages":55,"modules":7,"ways":"1111222222333333445555445666677698898999989337aaaabb7ab","times":"a6ac86b6ac86b6cc86b77a865c78a96586aacac444896a7bcc98448","blurb":"Likelihoods written row by row, standard errors from one hill, routines that stop too early, false laws with true answers, hidden groups, and penalties.","tags":["maximum likelihood","optimisation","inference","mixtures","penalties"],"prerequisites":["foundations","ols"],"outcomes":["Write the likelihood of data that are cut off, unfinished or hidden, one row at a time","Read a standard error off a hill, and tell a top from a ridge or a road without end","Say what a false law still gets right, and compare two laws fairly","Find groups and regimes that nobody labelled, with the EM algorithm","Choose a penalty on hidden data, and know what a t statistic is worth after a search"]},
    {"id":"forecast","slug":"univariate-time-series-forecasting","num":"10","title":"Univariate Time Series & Forecasting","shortTitle":"Forecasting","level":"Intermediate","stages":54,"modules":7,"ways":"1111222233334444445555554777777688888988988aaaabbaaaba","times":"a6ac97a6ac97b7bd97b7cd864c6be874a6dbdbe3449a69bbe93429","blurb":"Stationarity, autocorrelation, ARMA and ARIMA, honest rolling trials, tests that tell skill from luck, and forecasts that are whole distributions.","tags":["time series","ARIMA","forecasting","forecast comparison","conformal prediction"],"prerequisites":["foundations","ols"],"outcomes":["Find the scale on which the past goes on, forecast there, and bring the answer home in the unit of the decision","Say what the memory of a series is worth, and which spikes are only chance","Write down how wide a forecast must be, and what its range leaves out","Try a forecast on days it had not seen, and find the leak when a trial looks too good","Tell skill from luck, between two forecasters or among forty, and know when their average is the best answer","Promise a whole distribution, score it, and keep the promise with bands that learn from every miss"]},
    {"id":"coint","slug":"cointegration-vecm-state-space","num":"11","title":"Cointegration, VECM & State-Space Models","shortTitle":"Cointegration & State Space","level":"Advanced","stages":53,"modules":7,"ways":"11112233333244444455555556666776aaaabbabba77889999977","times":"b6cd86b7cd96d7ef96c6ee965b6dc864b6acbd443896bdacc3458","blurb":"Walks that are tied and walks that are not, error correction, the Kalman filter, trends, cycles and breaks, and a nowcast from figures that arrive one by one.","tags":["cointegration","VECM","state space","trends and breaks","nowcasting"],"prerequisites":["forecast","var"],"outcomes":["Tell a series that wanders from one that comes home, and say so when the data cannot tell","Find the tie between wandering series, and pay the price of having searched for it","Say who closes a gap, how fast, and what stays after a surprise","Follow a level that nobody sees, and know how much of each surprise to believe","Split output into trend and cycle, and show how much of the answer was assumed","Date a break honestly, and nowcast a quarter from figures that arrive one by one"]},
    {"id":"financial","slug":"financial-econometrics-risk-factor-models","num":"12","title":"Financial Econometrics, Risk & Factor Models","shortTitle":"Financial Econometrics","level":"Expert","stages":54,"modules":7,"ways":"1111112222223333334444555776766788889988899aabbbbbabab","times":"a7ec95d6bd96b7dc95b6fd954e9gd96496aeacc5348acb6aac5238","blurb":"Nobody knows which way a price will go, but how far can be forecast: GARCH, value at risk, realised volatility, lucky backtests, and crashes that come together.","tags":["returns","volatility","GARCH","tail risk","factor models","realised variance","copulas"],"prerequisites":["mle","forecast","gmm"],"outcomes":["Say what an average return hides, and how many years it takes to know one","Tell the direction of a price from its size, and give a test of direction an honest error","Fit a volatility model, and say whether the storm is long or the climate has changed","Draw a value at risk with its shortfall, and catch a risk report that passed its count","Set the bar that luck gives the best of a thousand backtests, and find what is left after the factors","Measure volatility inside the day, and judge its forecasts fairly although nobody sees the truth","Say how bad a day can be, and how often two prices share their worst days"]},
    {"id":"design","slug":"experiments-discontinuities-synthetic-control","num":"13","title":"Experiments, Discontinuities & Synthetic Controls","shortTitle":"Designs","level":"Intermediate","stages":54,"modules":5,"ways":"11331223113134554444545666777567668889988988aaaabbbaaa","times":"99b6c83a3424796cc9c3327a6bacaa3328bb6bd93328c6cbcd3428","blurb":"The best evidence is a coin. Where nobody tossed one, find the place where the world came closest to tossing it, and say how close it came.","tags":["causal inference","experiments","policy"],"prerequisites":["did","iv2sls"],"outcomes":["Test an effect with nothing but the coin that assigned it, and plan an experiment that can find it","Estimate the jump at a line, choose the window, and report an interval that keeps its promise","Look for the hand that moved people across the line, and use a line that only nudges","Build the country that would have been from the countries that were, and say how large a miss is usual","Weigh places and years together when no mixture of places fits"]},
    {"id":"causalml","slug":"causal-machine-learning","num":"14","title":"Causal Machine Learning","shortTitle":"Causal ML","level":"Advanced","stages":54,"modules":5,"ways":"1122222122334343333445566666556557778888888799999aaaa9","times":"a7bc9cb338a6aeabad438a6cbcab93438a7cbcbae439a6cabbc349","blurb":"A machine that predicts well can answer a causal question, if you ask it only for what it is good at. Double selection, orthogonal scores, doubly robust estimation, causal forests and policy learning, each written out in numpy.","tags":["causal inference","machine learning","policy"],"prerequisites":["did","iv2sls","mle"],"outcomes":["Let a machine choose the controls without losing the one that matters","Build an estimate on orthogonal scores and cross-fitting, and say what they cannot repair","Check overlap, and estimate an average effect with two chances to be right","Find out who gains, and test whether the difference is real","Turn effects into a rule, and judge the rule on people who did not choose it"]},
    {"id":"bayes","slug":"bayesian-econometrics","num":"15","title":"Bayesian Econometrics","shortTitle":"Bayes","level":"Intermediate","stages":56,"modules":5,"ways":"1111221212334444444345555666655667777787887899999aaa9a9a","times":"96a9bc3448a9c6dba4548abc7bcbb3448d6bdcd44549c6cdcadc444a","blurb":"Say what you believed, let the data argue with it, and every question about the unknown gets a direct answer. What that buys, and what it costs.","tags":["priors","posterior simulation","hierarchical models","time-varying parameters"],"prerequisites":["mle"],"outcomes":["Turn what you knew before the data into a prior, and say how many observations it is worth","Weigh and average models by how well they would have forecast","Write a sampler in twenty lines, and tell a good chain from a bad one","Borrow strength across many small units, and know what a ranking cannot say","Follow parameters that move, and choose the action that costs least"]},
    {"id":"implied","slug":"option-implied-information","num":"16","title":"What Option Prices Know","shortTitle":"Option Prices","level":"Advanced","stages":64,"modules":5,"ways":"11122111221333344333435566665656566777778887778889999a9999999999","times":"a5bbeac434796acbe9432796bcbaa944347999b6b8ea43349b69caebb443494a","blurb":"An option price is a bet about a distribution. Read the bet, find what was paid for safety rather than for truth, and test whether anyone’s bets say something about tomorrow.","tags":["options","implied volatility","risk premia","dealer hedging","predictability"],"prerequisites":["financial"],"outcomes":["Read the forward, the volatility and the whole distribution out of a chain of quotes","Tell a price for risk from a forecast, and measure the difference","Say what a dealer’s hedge does to a price, and what a sign on a trade cannot show","Judge how much options know about the size of a move, and why a blurred reading flatters the past","Test a signal from the option market with its tries, its costs and its decay counted in"]},
  ].map((topic) => Object.freeze({ ...topic, tags: Object.freeze(topic.tags), prerequisites: Object.freeze(topic.prerequisites), outcomes: Object.freeze(topic.outcomes) }));
  window.TOPIC_META = Object.freeze(topics);
  window.TOPIC_BY_ID = Object.freeze(Object.fromEntries(topics.map((topic) => [topic.id, topic])));
  window.LEARNING_PATHS = Object.freeze([
    {"id":"complete-core","title":"Quant economist","eyebrow":"Complete academy","blurb":"Build statistical foundations, causal reasoning, forecasting, structural dynamics, risk, and modern estimation in one coherent sequence.","courses":["foundations","ols","mle","logit","did","iv2sls","design","panel","bayes","forecast","var","coint","gmm","causalml","financial","implied"]},
    {"id":"causal","title":"Causal inference","eyebrow":"Policy & research","blurb":"Learn counterfactual reasoning, experiments, instruments, jumps, synthetic controls, panel variation, moment conditions, and machine learning for effects.","courses":["foundations","ols","did","iv2sls","design","panel","gmm","causalml"]},
    {"id":"applied-micro","title":"Applied microeconometrics","eyebrow":"Outcomes & heterogeneity","blurb":"Model continuous and binary outcomes, then exploit panel structure, instruments, robust estimation, and priors that borrow strength across small units.","courses":["foundations","ols","mle","logit","panel","bayes","iv2sls","gmm"]},
    {"id":"time-series","title":"Macro forecasting","eyebrow":"Dynamics & nowcasts","blurb":"Move from univariate forecasts to VAR systems, cointegration, error correction, and real-time state estimation.","courses":["foundations","ols","forecast","var","coint","gmm"]},
    {"id":"markets-risk","title":"Markets & risk","eyebrow":"Financial econometrics","blurb":"Build likelihood and time-series foundations before volatility, tail risk, factors, backtests, and what option prices know.","courses":["foundations","ols","mle","forecast","gmm","financial","implied"]},
  ].map((path) => Object.freeze({ ...path, courses: Object.freeze(path.courses) })));
})();

;
(() => {
  "use strict";
  const skills = [
    {"id":"ols.least-squares-geometry","courseId":"ols","order":1,"title":"Least-squares geometry"},
    {"id":"ols.coefficient-interpretation","courseId":"ols","order":2,"title":"Coefficient interpretation"},
    {"id":"ols.matrix-estimator","courseId":"ols","order":3,"title":"The matrix OLS estimator"},
    {"id":"ols.sampling-uncertainty","courseId":"ols","order":4,"title":"Sampling uncertainty"},
    {"id":"ols.t-inference","courseId":"ols","order":5,"title":"t inference"},
    {"id":"ols.gauss-markov","courseId":"ols","order":6,"title":"Gauss-Markov conditions"},
    {"id":"ols.robust-standard-errors","courseId":"ols","order":7,"title":"Robust standard errors"},
    {"id":"ols.clustered-errors","courseId":"ols","order":8,"title":"Clustered standard errors"},
    {"id":"ols.serial-correlation","courseId":"ols","order":9,"title":"Errors that remember","after":["ols.robust-standard-errors"]},
    {"id":"ols.omitted-variables","courseId":"ols","order":10,"title":"What a missing variable does","after":["ols.coefficient-interpretation"]},
    {"id":"ols.bad-controls","courseId":"ols","order":11,"title":"Good and bad controls"},
    {"id":"ols.quantile-regression","courseId":"ols","order":12,"title":"Lines at other places than the average","after":["ols.coefficient-interpretation"]},
    {"id":"ols.quantile-interpretation","courseId":"ols","order":13,"title":"Places and persons"},
    {"id":"iv2sls.endogeneity","courseId":"iv2sls","order":1,"title":"Endogeneity diagnosis","after":["ols.robust-standard-errors"]},
    {"id":"iv2sls.instrument-relevance","courseId":"iv2sls","order":2,"title":"Instrument relevance"},
    {"id":"iv2sls.exclusion-restriction","courseId":"iv2sls","order":3,"title":"The exclusion restriction"},
    {"id":"iv2sls.first-stage","courseId":"iv2sls","order":4,"title":"First-stage design"},
    {"id":"iv2sls.two-stage-least-squares","courseId":"iv2sls","order":5,"title":"Two-stage least squares"},
    {"id":"iv2sls.weak-instrument-diagnostics","courseId":"iv2sls","order":6,"title":"Weak-instrument diagnostics"},
    {"id":"iv2sls.overidentification","courseId":"iv2sls","order":7,"title":"Over-identification diagnostics"},
    {"id":"iv2sls.first-stage-strength","courseId":"iv2sls","order":8,"title":"The concentration parameter","after":["iv2sls.weak-instrument-diagnostics"]},
    {"id":"iv2sls.anderson-rubin","courseId":"iv2sls","order":9,"title":"Anderson–Rubin inference"},
    {"id":"iv2sls.compliers","courseId":"iv2sls","order":10,"title":"Compliers and the LATE","after":["iv2sls.two-stage-least-squares"]},
    {"id":"iv2sls.marginal-effects","courseId":"iv2sls","order":11,"title":"Marginal treatment effects"},
    {"id":"iv2sls.examiner-designs","courseId":"iv2sls","order":12,"title":"Examiner and judge designs","after":["iv2sls.compliers","iv2sls.first-stage-strength"]},
    {"id":"iv2sls.shift-share","courseId":"iv2sls","order":13,"title":"Shift-share designs","after":["iv2sls.two-stage-least-squares"]},
    {"id":"did.counterfactual-trend","courseId":"did","order":1,"title":"Counterfactual trends","after":["ols.robust-standard-errors"]},
    {"id":"did.two-by-two-did","courseId":"did","order":2,"title":"The 2x2 DiD estimator"},
    {"id":"did.did-regression","courseId":"did","order":3,"title":"DiD regression"},
    {"id":"did.parallel-trends","courseId":"did","order":4,"title":"Parallel-trends assessment"},
    {"id":"did.event-study","courseId":"did","order":5,"title":"Event-study dynamics"},
    {"id":"did.staggered-adoption","courseId":"did","order":6,"title":"Staggered treatment timing"},
    {"id":"did.did-inference","courseId":"did","order":7,"title":"DiD inference","after":["did.did-regression"]},
    {"id":"did.forbidden-comparisons","courseId":"did","order":8,"title":"Two-by-twos inside the regression","after":["did.staggered-adoption"]},
    {"id":"did.twfe-weights","courseId":"did","order":9,"title":"Weights of two-way fixed effects"},
    {"id":"did.group-time-effects","courseId":"did","order":10,"title":"Group-time effects","after":["did.forbidden-comparisons"]},
    {"id":"did.imputation","courseId":"did","order":11,"title":"Imputing the missing outcome"},
    {"id":"did.sensitivity-bounds","courseId":"did","order":12,"title":"How much violation a result survives","after":["did.parallel-trends","did.event-study"]},
    {"id":"did.doubly-robust-did","courseId":"did","order":13,"title":"Parallel trends given the past","after":["did.parallel-trends"]},
    {"id":"did.triple-differences","courseId":"did","order":14,"title":"A third difference"},
    {"id":"did.treatment-dose","courseId":"did","order":15,"title":"Treatments with a dose","after":["did.group-time-effects"]},
    {"id":"var.var-stationarity","courseId":"var","order":1,"title":"Memory and stationarity","after":["ols.robust-standard-errors"]},
    {"id":"var.var-lag-selection","courseId":"var","order":2,"title":"Choosing the lag length"},
    {"id":"var.var-estimation","courseId":"var","order":3,"title":"Estimating the system"},
    {"id":"var.var-stability","courseId":"var","order":4,"title":"Stability of a system"},
    {"id":"var.impulse-responses","courseId":"var","order":5,"title":"Impulse responses"},
    {"id":"var.forecast-error-variance","courseId":"var","order":6,"title":"Shares of a forecast error"},
    {"id":"var.granger-forecasting","courseId":"var","order":7,"title":"Granger causality and forecasting"},
    {"id":"var.shock-identification","courseId":"var","order":8,"title":"Naming a shock","after":["var.impulse-responses"]},
    {"id":"var.external-instruments","courseId":"var","order":9,"title":"A witness from outside","after":["iv2sls.weak-instrument-diagnostics"]},
    {"id":"var.local-projections","courseId":"var","order":10,"title":"Work it out and look it up","after":["var.impulse-responses"]},
    {"id":"var.state-dependence","courseId":"var","order":11,"title":"One record, split in two"},
    {"id":"var.minnesota-prior","courseId":"var","order":12,"title":"A belief as invented quarters","after":["var.var-lag-selection"]},
    {"id":"var.prior-tightness","courseId":"var","order":13,"title":"How firmly to believe"},
    {"id":"panel.panel-structure","courseId":"panel","order":1,"title":"Panel-data structure","after":["ols.robust-standard-errors"]},
    {"id":"panel.pooled-bias","courseId":"panel","order":2,"title":"Pooled-OLS bias"},
    {"id":"panel.within-estimator","courseId":"panel","order":3,"title":"The within estimator"},
    {"id":"panel.fe-inference","courseId":"panel","order":4,"title":"Fixed-effects inference"},
    {"id":"panel.random-effects","courseId":"panel","order":5,"title":"Random-effects assumptions"},
    {"id":"panel.hausman","courseId":"panel","order":6,"title":"Hausman comparison"},
    {"id":"panel.dynamic-panel","courseId":"panel","order":7,"title":"Dynamic-panel identification"},
    {"id":"panel.cluster-level","courseId":"panel","order":8,"title":"The level of clustering","after":["panel.fe-inference"]},
    {"id":"panel.two-way-clusters","courseId":"panel","order":9,"title":"Two-way clustering"},
    {"id":"panel.nickell-bias","courseId":"panel","order":10,"title":"Nickell’s bias","after":["panel.dynamic-panel"]},
    {"id":"panel.instrument-count","courseId":"panel","order":11,"title":"Counting instruments"},
    {"id":"panel.common-shocks","courseId":"panel","order":12,"title":"Unequal doses of common shocks","after":["panel.within-estimator"]},
    {"id":"panel.matrix-completion","courseId":"panel","order":13,"title":"Filling empty cells"},
    {"id":"logit.lpm-limits","courseId":"logit","order":1,"title":"What a line through yes and no can do","after":["ols.robust-standard-errors"]},
    {"id":"logit.binary-links","courseId":"logit","order":2,"title":"The hidden number behind a yes"},
    {"id":"logit.binary-mle","courseId":"logit","order":3,"title":"The top of a logit"},
    {"id":"logit.odds-ratios","courseId":"logit","order":4,"title":"Reading an odds ratio","after":["logit.binary-links"]},
    {"id":"logit.marginal-effects","courseId":"logit","order":5,"title":"Effects in points"},
    {"id":"logit.classification","courseId":"logit","order":6,"title":"Judging yes-or-no verdicts","after":["logit.binary-links"]},
    {"id":"logit.calibration","courseId":"logit","order":7,"title":"Probability calibration","after":["logit.classification","logit.proper-scores"]},
    {"id":"logit.random-utility","courseId":"logit","order":8,"title":"Random utility and choice among many","after":["logit.binary-links","logit.binary-mle"]},
    {"id":"logit.irrelevant-alternatives","courseId":"logit","order":9,"title":"Independence of irrelevant alternatives"},
    {"id":"logit.mixed-logit","courseId":"logit","order":10,"title":"Tastes that differ"},
    {"id":"logit.demand-inversion","courseId":"logit","order":11,"title":"Demand from market shares","after":["logit.mixed-logit","iv2sls.two-stage-least-squares"]},
    {"id":"logit.proper-scores","courseId":"logit","order":12,"title":"Proper scores","after":["logit.classification"]},
    {"id":"logit.separation","courseId":"logit","order":13,"title":"Separation and few events","after":["logit.binary-mle"]},
    {"id":"gmm.moment-conditions","courseId":"gmm","order":1,"title":"Moment conditions","after":["ols.robust-standard-errors","iv2sls.overidentification"]},
    {"id":"gmm.gmm-identification","courseId":"gmm","order":2,"title":"GMM identification"},
    {"id":"gmm.gmm-criterion","courseId":"gmm","order":3,"title":"The GMM criterion"},
    {"id":"gmm.iv-as-gmm","courseId":"gmm","order":4,"title":"IV as GMM"},
    {"id":"gmm.efficient-weighting","courseId":"gmm","order":5,"title":"Efficient GMM weighting"},
    {"id":"gmm.j-test","courseId":"gmm","order":6,"title":"The J test"},
    {"id":"gmm.gmm-variance","courseId":"gmm","order":7,"title":"Robust GMM variance"},
    {"id":"gmm.weak-identification","courseId":"gmm","order":8,"title":"Weak identification","after":["gmm.gmm-identification","iv2sls.weak-instrument-diagnostics"]},
    {"id":"gmm.s-sets","courseId":"gmm","order":9,"title":"S sets"},
    {"id":"gmm.pricing-kernel","courseId":"gmm","order":10,"title":"The pricing kernel","after":["gmm.gmm-criterion","gmm.j-test"]},
    {"id":"gmm.volatility-bounds","courseId":"gmm","order":11,"title":"Volatility bounds"},
    {"id":"gmm.simulated-moments","courseId":"gmm","order":12,"title":"Simulated moments","after":["gmm.gmm-variance","foundations.monte-carlo"]},
    {"id":"gmm.moment-sensitivity","courseId":"gmm","order":13,"title":"Sensitivity to moments"},
    {"id":"foundations.probability-models","courseId":"foundations","order":1,"title":"Probability models"},
    {"id":"foundations.expectation-variance","courseId":"foundations","order":2,"title":"Expectation and variance"},
    {"id":"foundations.law-large-numbers","courseId":"foundations","order":3,"title":"Law of Large Numbers"},
    {"id":"foundations.central-limit-theorem","courseId":"foundations","order":4,"title":"Central Limit Theorem"},
    {"id":"foundations.estimator-properties","courseId":"foundations","order":5,"title":"Estimator properties"},
    {"id":"foundations.monte-carlo","courseId":"foundations","order":6,"title":"Monte Carlo experiments"},
    {"id":"foundations.bootstrap","courseId":"foundations","order":7,"title":"Bootstrap inference"},
    {"id":"foundations.test-power","courseId":"foundations","order":8,"title":"Power and the significance filter"},
    {"id":"foundations.multiple-testing","courseId":"foundations","order":9,"title":"Many tests"},
    {"id":"foundations.influence-functions","courseId":"foundations","order":10,"title":"Influence functions"},
    {"id":"foundations.delta-method","courseId":"foundations","order":11,"title":"The delta method"},
    {"id":"mle.likelihood","courseId":"mle","order":1,"title":"Likelihood construction","after":["foundations.bootstrap","ols.robust-standard-errors"]},
    {"id":"mle.score","courseId":"mle","order":2,"title":"Score equations"},
    {"id":"mle.information","courseId":"mle","order":3,"title":"Information and curvature"},
    {"id":"mle.mle-identification","courseId":"mle","order":4,"title":"Likelihood identification"},
    {"id":"mle.numerical-optimization","courseId":"mle","order":5,"title":"Numerical optimisation"},
    {"id":"mle.mle-robust-inference","courseId":"mle","order":6,"title":"Robust likelihood inference"},
    {"id":"mle.model-comparison","courseId":"mle","order":7,"title":"Likelihood model comparison"},
    {"id":"mle.em-algorithm","courseId":"mle","order":8,"title":"The EM algorithm"},
    {"id":"mle.hidden-regimes","courseId":"mle","order":9,"title":"Mixtures and regimes"},
    {"id":"mle.penalised-likelihood","courseId":"mle","order":10,"title":"Penalties and cross-validation"},
    {"id":"mle.post-selection","courseId":"mle","order":11,"title":"Inference after selection"},
    {"id":"forecast.series-transformations","courseId":"forecast","order":1,"title":"Series transformations","after":["foundations.bootstrap","ols.robust-standard-errors"]},
    {"id":"forecast.univariate-stationarity","courseId":"forecast","order":2,"title":"Univariate stationarity"},
    {"id":"forecast.acf-pacf","courseId":"forecast","order":3,"title":"ACF and PACF diagnostics"},
    {"id":"forecast.arma","courseId":"forecast","order":4,"title":"ARMA dynamics"},
    {"id":"forecast.arima","courseId":"forecast","order":5,"title":"ARIMA modeling"},
    {"id":"forecast.forecast-diagnostics","courseId":"forecast","order":6,"title":"Forecast diagnostics"},
    {"id":"forecast.rolling-evaluation","courseId":"forecast","order":7,"title":"Rolling evaluation and leaks"},
    {"id":"forecast.equal-accuracy","courseId":"forecast","order":8,"title":"Testing equal accuracy"},
    {"id":"forecast.combination","courseId":"forecast","order":9,"title":"Combining forecasts"},
    {"id":"forecast.distribution-scores","courseId":"forecast","order":10,"title":"Scoring a distribution"},
    {"id":"forecast.conformal-bands","courseId":"forecast","order":11,"title":"Conformal bands"},
    {"id":"coint.unit-roots","courseId":"coint","order":1,"title":"Unit-root testing","after":["forecast.rolling-evaluation","var.granger-forecasting"]},
    {"id":"coint.spurious-regression","courseId":"coint","order":2,"title":"Spurious regression"},
    {"id":"coint.engle-granger","courseId":"coint","order":3,"title":"Engle-Granger cointegration"},
    {"id":"coint.johansen","courseId":"coint","order":4,"title":"Johansen rank analysis"},
    {"id":"coint.vecm","courseId":"coint","order":5,"title":"Vector error correction"},
    {"id":"coint.kalman-filter","courseId":"coint","order":6,"title":"Kalman filtering"},
    {"id":"coint.nowcasting","courseId":"coint","order":7,"title":"Nowcasting on a ragged edge"},
    {"id":"coint.dynamic-factor","courseId":"coint","order":8,"title":"Dynamic factors"},
    {"id":"coint.news","courseId":"coint","order":9,"title":"What a release changes"},
    {"id":"coint.trend-cycle","courseId":"coint","order":10,"title":"Trends and cycles","after":["coint.kalman-filter","coint.unit-roots"]},
    {"id":"coint.breaks","courseId":"coint","order":11,"title":"Breaks at unknown dates","after":["coint.unit-roots","coint.trend-cycle"]},
    {"id":"financial.returns","courseId":"financial","order":1,"title":"Returns","after":["mle.model-comparison","forecast.rolling-evaluation","gmm.gmm-variance"]},
    {"id":"financial.volatility-clustering","courseId":"financial","order":2,"title":"Wild days in company"},
    {"id":"financial.garch","courseId":"financial","order":3,"title":"GARCH"},
    {"id":"financial.value-at-risk","courseId":"financial","order":4,"title":"Value at risk"},
    {"id":"financial.expected-shortfall","courseId":"financial","order":5,"title":"Expected shortfall"},
    {"id":"financial.factor-models","courseId":"financial","order":6,"title":"Factors and alpha"},
    {"id":"financial.risk-backtesting","courseId":"financial","order":7,"title":"Backtests and their luck"},
    {"id":"financial.realised-variance","courseId":"financial","order":8,"title":"Realised variance"},
    {"id":"financial.volatility-forecasts","courseId":"financial","order":9,"title":"Forecasting volatility and judging it"},
    {"id":"financial.extreme-values","courseId":"financial","order":10,"title":"The tail beyond the line"},
    {"id":"financial.tail-dependence","courseId":"financial","order":11,"title":"Worst days in common"},
    {"id":"design.randomisation-inference","courseId":"design","order":1,"title":"Randomisation inference","after":["did.counterfactual-trend"]},
    {"id":"design.missing-outcomes","courseId":"design","order":2,"title":"Whom the coin covers"},
    {"id":"design.precision-and-power","courseId":"design","order":3,"title":"Precision and power","after":["design.randomisation-inference"]},
    {"id":"design.local-lines","courseId":"design","order":4,"title":"Local lines at a cut-off"},
    {"id":"design.window-and-bias","courseId":"design","order":5,"title":"Window, bias and honest intervals"},
    {"id":"design.manipulation","courseId":"design","order":6,"title":"Who knew the line"},
    {"id":"design.fuzzy-and-kinked","courseId":"design","order":7,"title":"Lines that nudge and rules that bend","after":["design.manipulation","iv2sls.instrument-relevance"]},
    {"id":"design.synthetic-control","courseId":"design","order":8,"title":"Synthetic control","after":["design.fuzzy-and-kinked","did.parallel-trends"]},
    {"id":"design.placebo-inference","courseId":"design","order":9,"title":"Placebo inference","after":["design.synthetic-control","design.randomisation-inference"]},
    {"id":"design.synthetic-did","courseId":"design","order":10,"title":"Both sides of a double difference"},
    {"id":"design.conformal-policy","courseId":"design","order":11,"title":"The years as the coin"},
    {"id":"causalml.regularisation-bias","courseId":"causalml","order":1,"title":"Regularisation bias","after":["did.counterfactual-trend","mle.model-comparison"]},
    {"id":"causalml.double-selection","courseId":"causalml","order":2,"title":"Double selection"},
    {"id":"causalml.orthogonal-scores","courseId":"causalml","order":3,"title":"Orthogonal scores"},
    {"id":"causalml.cross-fitting","courseId":"causalml","order":4,"title":"Cross-fitting"},
    {"id":"causalml.overlap","courseId":"causalml","order":5,"title":"Overlap"},
    {"id":"causalml.doubly-robust","courseId":"causalml","order":6,"title":"Doubly robust estimation"},
    {"id":"causalml.honest-groups","courseId":"causalml","order":7,"title":"Honest groups"},
    {"id":"causalml.testing-heterogeneity","courseId":"causalml","order":8,"title":"Testing who gains"},
    {"id":"causalml.policy-value","courseId":"causalml","order":9,"title":"The value of a rule"},
    {"id":"causalml.adaptive-data","courseId":"causalml","order":10,"title":"Data from a system that learns"},
    {"id":"bayes.updating","courseId":"bayes","order":1,"title":"Updating a belief","after":["mle.likelihood"]},
    {"id":"bayes.credible-intervals","courseId":"bayes","order":2,"title":"Credible and confidence intervals"},
    {"id":"bayes.prior-regression","courseId":"bayes","order":3,"title":"Priors on coefficients"},
    {"id":"bayes.model-evidence","courseId":"bayes","order":4,"title":"Evidence and model averaging"},
    {"id":"bayes.samplers","courseId":"bayes","order":5,"title":"Samplers"},
    {"id":"bayes.chain-diagnostics","courseId":"bayes","order":6,"title":"Chain diagnostics"},
    {"id":"bayes.partial-pooling","courseId":"bayes","order":7,"title":"Partial pooling","after":["bayes.updating"]},
    {"id":"bayes.ranking","courseId":"bayes","order":8,"title":"Rankings"},
    {"id":"bayes.moving-parameters","courseId":"bayes","order":9,"title":"Parameters that move","after":["bayes.updating"]},
    {"id":"bayes.decisions","courseId":"bayes","order":10,"title":"Decisions","after":["bayes.credible-intervals"]},
    {"id":"implied.parity-forward","courseId":"implied","order":1,"title":"The forward inside the prices","after":["financial.risk-backtesting","financial.volatility-clustering"]},
    {"id":"implied.implied-volatility","courseId":"implied","order":2,"title":"Implied volatility as a unit"},
    {"id":"implied.density","courseId":"implied","order":3,"title":"The distribution in the prices"},
    {"id":"implied.smile-arbitrage","courseId":"implied","order":4,"title":"A curve that sells nothing for less than nothing"},
    {"id":"implied.priced-chances","courseId":"implied","order":5,"title":"Priced chances and true chances"},
    {"id":"implied.variance-premium","courseId":"implied","order":6,"title":"The variance risk premium"},
    {"id":"implied.dealer-hedging","courseId":"implied","order":7,"title":"The hedged seller"},
    {"id":"implied.trade-signs","courseId":"implied","order":8,"title":"What a signed trade says"},
    {"id":"implied.signal-testing","courseId":"implied","order":9,"title":"What a signal must survive"},
    {"id":"implied.signal-rent","courseId":"implied","order":10,"title":"The bill behind a forecast"},
  ].map(Object.freeze);
  window.COURSE_SKILLS = Object.freeze(Object.fromEntries(Object.entries({"ols":["ols.least-squares-geometry","ols.coefficient-interpretation","ols.matrix-estimator","ols.sampling-uncertainty","ols.t-inference","ols.gauss-markov","ols.robust-standard-errors","ols.clustered-errors","ols.serial-correlation","ols.omitted-variables","ols.bad-controls","ols.quantile-regression","ols.quantile-interpretation"],"iv2sls":["iv2sls.endogeneity","iv2sls.instrument-relevance","iv2sls.exclusion-restriction","iv2sls.first-stage","iv2sls.two-stage-least-squares","iv2sls.weak-instrument-diagnostics","iv2sls.overidentification","iv2sls.first-stage-strength","iv2sls.anderson-rubin","iv2sls.compliers","iv2sls.marginal-effects","iv2sls.examiner-designs","iv2sls.shift-share"],"did":["did.counterfactual-trend","did.two-by-two-did","did.did-regression","did.parallel-trends","did.event-study","did.staggered-adoption","did.did-inference","did.forbidden-comparisons","did.twfe-weights","did.group-time-effects","did.imputation","did.sensitivity-bounds","did.doubly-robust-did","did.triple-differences","did.treatment-dose"],"var":["var.var-stationarity","var.var-lag-selection","var.var-estimation","var.var-stability","var.impulse-responses","var.forecast-error-variance","var.granger-forecasting","var.shock-identification","var.external-instruments","var.local-projections","var.state-dependence","var.minnesota-prior","var.prior-tightness"],"panel":["panel.panel-structure","panel.pooled-bias","panel.within-estimator","panel.fe-inference","panel.random-effects","panel.hausman","panel.dynamic-panel","panel.cluster-level","panel.two-way-clusters","panel.nickell-bias","panel.instrument-count","panel.common-shocks","panel.matrix-completion"],"logit":["logit.lpm-limits","logit.binary-links","logit.binary-mle","logit.odds-ratios","logit.marginal-effects","logit.classification","logit.calibration","logit.random-utility","logit.irrelevant-alternatives","logit.mixed-logit","logit.demand-inversion","logit.proper-scores","logit.separation"],"gmm":["gmm.moment-conditions","gmm.gmm-identification","gmm.gmm-criterion","gmm.iv-as-gmm","gmm.efficient-weighting","gmm.j-test","gmm.gmm-variance","gmm.weak-identification","gmm.s-sets","gmm.pricing-kernel","gmm.volatility-bounds","gmm.simulated-moments","gmm.moment-sensitivity"],"foundations":["foundations.probability-models","foundations.expectation-variance","foundations.law-large-numbers","foundations.central-limit-theorem","foundations.estimator-properties","foundations.monte-carlo","foundations.bootstrap","foundations.test-power","foundations.multiple-testing","foundations.influence-functions","foundations.delta-method"],"mle":["mle.likelihood","mle.score","mle.information","mle.mle-identification","mle.numerical-optimization","mle.mle-robust-inference","mle.model-comparison","mle.em-algorithm","mle.hidden-regimes","mle.penalised-likelihood","mle.post-selection"],"forecast":["forecast.series-transformations","forecast.univariate-stationarity","forecast.acf-pacf","forecast.arma","forecast.arima","forecast.forecast-diagnostics","forecast.rolling-evaluation","forecast.equal-accuracy","forecast.combination","forecast.distribution-scores","forecast.conformal-bands"],"coint":["coint.unit-roots","coint.spurious-regression","coint.engle-granger","coint.johansen","coint.vecm","coint.kalman-filter","coint.nowcasting","coint.dynamic-factor","coint.news","coint.trend-cycle","coint.breaks"],"financial":["financial.returns","financial.volatility-clustering","financial.garch","financial.value-at-risk","financial.expected-shortfall","financial.factor-models","financial.risk-backtesting","financial.realised-variance","financial.volatility-forecasts","financial.extreme-values","financial.tail-dependence"],"design":["design.randomisation-inference","design.missing-outcomes","design.precision-and-power","design.local-lines","design.window-and-bias","design.manipulation","design.fuzzy-and-kinked","design.synthetic-control","design.placebo-inference","design.synthetic-did","design.conformal-policy"],"causalml":["causalml.regularisation-bias","causalml.double-selection","causalml.orthogonal-scores","causalml.cross-fitting","causalml.overlap","causalml.doubly-robust","causalml.honest-groups","causalml.testing-heterogeneity","causalml.policy-value","causalml.adaptive-data"],"bayes":["bayes.updating","bayes.credible-intervals","bayes.prior-regression","bayes.model-evidence","bayes.samplers","bayes.chain-diagnostics","bayes.partial-pooling","bayes.ranking","bayes.moving-parameters","bayes.decisions"],"implied":["implied.parity-forward","implied.implied-volatility","implied.density","implied.smile-arbitrage","implied.priced-chances","implied.variance-premium","implied.dealer-hedging","implied.trade-signs","implied.signal-testing","implied.signal-rent"]}).map(([id, list]) => [id, Object.freeze(list)])));
  window.SKILL_CATALOG = Object.freeze(skills);
  window.SKILL_BY_ID = Object.freeze(Object.fromEntries(skills.map((skill) => [skill.id, skill])));
})();

;
(() => {
  "use strict";
  const ids = {"ols":["ols-line-01","ols-line-02","ols-line-03","ols-line-04","ols-line-05","ols-math-01","ols-math-02","ols-math-03","ols-math-04","ols-inference-01","ols-inference-02","ols-inference-03","ols-inference-04","ols-inference-05","ols-inference-06","ols-assumptions-01","ols-assumptions-02","ols-assumptions-03","ols-assumptions-04","ols-assumptions-05","ols-robust-pieces","ols-robust-dial","ols-robust-clusters","ols-robust-laws","ols-robust-wild","ols-robust-memory","ols-robust-rate","ols-robust-forty","ols-robust-count","ols-robust-when","ols-robust-referee","ols-controls-leftover","ols-controls-dial","ols-controls-schools","ols-controls-bad","ols-controls-whose","ols-controls-strength","ols-controls-value","ols-controls-table","ols-controls-moved","ols-controls-choose","ols-controls-gap","ols-quantile-fan","ols-quantile-dial","ols-quantile-engel","ols-quantile-sure","ols-quantile-real","ols-quantile-not","ols-quantile-town","ols-quantile-read","ols-quantile-bakery","ols-quantile-country","ols-quantile-minimum"],"iv2sls":["iv2sls-why-ols-fails-01","iv2sls-why-ols-fails-02","iv2sls-why-ols-fails-03","iv2sls-why-ols-fails-04","iv2sls-why-ols-fails-05","iv2sls-why-ols-fails-06","iv2sls-instruments-01","iv2sls-instruments-02","iv2sls-instruments-03","iv2sls-instruments-04","iv2sls-instruments-05","iv2sls-instruments-06","iv2sls-instruments-07","iv2sls-instruments-08","iv2sls-2sls-01","iv2sls-2sls-02","iv2sls-2sls-03","iv2sls-2sls-04","iv2sls-2sls-05","iv2sls-2sls-06","iv2sls-2sls-07","iv2sls-2sls-08","iv2sls-diagnostics-01","iv2sls-diagnostics-02","iv2sls-diagnostics-03","iv2sls-diagnostics-04","iv2sls-diagnostics-05","iv2sls-diagnostics-06","iv2sls-diagnostics-07","iv2sls-diagnostics-08","iv2sls-diagnostics-09","iv2sls-weak-idea","iv2sls-weak-dial","iv2sls-weak-test","iv2sls-weak-spending","iv2sls-weak-share","iv2sls-weak-practice","iv2sls-weak-agree","iv2sls-weak-remains","iv2sls-weak-line","iv2sls-weak-safe","iv2sls-weak-referee","iv2sls-late-four","iv2sls-late-dial","iv2sls-late-who","iv2sls-late-describe","iv2sls-late-curve","iv2sls-late-states","iv2sls-late-controls","iv2sls-late-winner","iv2sls-late-average","iv2sls-late-names","iv2sls-late-minister","iv2sls-designs-judges","iv2sls-designs-alike","iv2sls-designs-every","iv2sls-designs-leave","iv2sls-designs-shocks","iv2sls-designs-count","iv2sls-designs-dial","iv2sls-designs-equal","iv2sls-designs-remains","iv2sls-designs-luck","iv2sls-designs-robots"],"did":["did-idea-01","did-idea-02","did-idea-03","did-idea-04","did-idea-05","did-idea-06","did-2x2-01","did-2x2-02","did-2x2-03","did-2x2-04","did-2x2-05","did-2x2-06","did-2x2-07","did-parallel-trends-01","did-parallel-trends-02","did-parallel-trends-03","did-parallel-trends-04","did-parallel-trends-05","did-parallel-trends-06","did-parallel-trends-07","did-parallel-trends-08","did-event-study-01","did-event-study-02","did-event-study-03","did-event-study-04","did-event-study-05","did-event-study-06","did-event-study-07","did-event-study-08","did-staggered-minus","did-staggered-dial","did-staggered-pairs","did-staggered-apart","did-staggered-weights","did-staggered-against","did-staggered-control","did-staggered-average","did-staggered-single","did-staggered-leave","did-modern-clean","did-modern-leads","did-modern-cells","did-modern-impute","did-modern-fill","did-modern-past","did-modern-dose","did-modern-sundays","did-modern-falling","did-modern-hand","did-modern-tools","did-modern-more","did-modern-merger","did-sensitivity-trap","did-sensitivity-filter","did-sensitivity-bounds","did-sensitivity-honest","did-sensitivity-similar","did-sensitivity-robust","did-sensitivity-third","did-sensitivity-passed","did-sensitivity-breakdown","did-sensitivity-twice","did-sensitivity-vapes"],"var":["var-from-ar1-to-var-01","var-from-ar1-to-var-02","var-from-ar1-to-var-03","var-from-ar1-to-var-04","var-from-ar1-to-var-05","var-from-ar1-to-var-06","var-from-ar1-to-var-07","var-estimation-lag-selection-01","var-estimation-lag-selection-02","var-estimation-lag-selection-03","var-estimation-lag-selection-04","var-estimation-lag-selection-05","var-estimation-lag-selection-06","var-estimation-lag-selection-07","var-irf-fevd-01","var-irf-fevd-02","var-irf-fevd-03","var-irf-fevd-04","var-irf-fevd-05","var-irf-fevd-06","var-irf-fevd-07","var-irf-fevd-08","var-granger-forecasting-01","var-granger-forecasting-02","var-granger-forecasting-03","var-granger-forecasting-04","var-granger-forecasting-05","var-granger-forecasting-06","var-granger-forecasting-07","var-granger-forecasting-08","var-identification-cloud","var-identification-dial","var-identification-four","var-identification-america","var-identification-path","var-identification-witness","var-identification-prior","var-identification-autumn","var-identification-ratio","var-identification-longer","var-identification-referee","var-projections-idea","var-projections-rate","var-projections-dial","var-projections-noise","var-projections-look","var-projections-state","var-projections-lags","var-projections-gap","var-projections-trust","var-projections-slump","var-bayesian-idea","var-bayesian-dial","var-bayesian-rows","var-bayesian-tightness","var-bayesian-contest","var-bayesian-prices","var-bayesian-quarters","var-bayesian-weights","var-bayesian-fit","var-bayesian-horse"],"panel":["panel-heterogeneity-01","panel-heterogeneity-02","panel-heterogeneity-03","panel-heterogeneity-04","panel-heterogeneity-05","panel-heterogeneity-06","panel-pooled-bias-01","panel-pooled-bias-02","panel-pooled-bias-03","panel-pooled-bias-04","panel-pooled-bias-05","panel-pooled-bias-06","panel-fixed-effects-01","panel-fixed-effects-02","panel-fixed-effects-03","panel-fixed-effects-04","panel-fixed-effects-05","panel-fixed-effects-06","panel-fixed-effects-07","panel-fixed-effects-08","panel-fixed-effects-09","panel-random-effects-01","panel-random-effects-02","panel-random-effects-03","panel-random-effects-04","panel-random-effects-05","panel-random-effects-06","panel-random-effects-07","panel-random-effects-08","panel-random-effects-09","panel-inference-idea","panel-inference-dial","panel-inference-ways","panel-inference-firms","panel-inference-sandwich","panel-inference-coin","panel-inference-level","panel-inference-classes","panel-inference-common","panel-inference-referee","panel-dynamic-idea","panel-dynamic-dial","panel-dynamic-past","panel-dynamic-firms","panel-dynamic-count","panel-dynamic-halves","panel-dynamic-more","panel-dynamic-bias","panel-dynamic-doubt","panel-dynamic-births","panel-factors-idea","panel-factors-dial","panel-factors-programme","panel-factors-cell","panel-factors-contest","panel-factors-holes","panel-factors-shrink","panel-factors-signs","panel-factors-switch","panel-factors-table","panel-factors-china"],"logit":["logit-why-lpm-fails-01","logit-why-lpm-fails-02","logit-why-lpm-fails-03","logit-why-lpm-fails-04","logit-why-lpm-fails-05","logit-why-lpm-fails-06","logit-why-lpm-fails-07","logit-the-model-01","logit-the-model-02","logit-the-model-03","logit-the-model-04","logit-the-model-05","logit-the-model-06","logit-the-model-07","logit-the-model-08","logit-interpreting-coefficients-01","logit-interpreting-coefficients-02","logit-interpreting-coefficients-03","logit-interpreting-coefficients-04","logit-interpreting-coefficients-05","logit-interpreting-coefficients-06","logit-interpreting-coefficients-07","logit-interpreting-coefficients-08","logit-interpreting-coefficients-09","logit-fit-and-classification-01","logit-fit-and-classification-02","logit-fit-and-classification-03","logit-fit-and-classification-04","logit-fit-and-classification-05","logit-fit-and-classification-06","logit-fit-and-classification-07","logit-fit-and-classification-08","logit-choice-idea","logit-choice-income","logit-choice-dial","logit-choice-iia","logit-choice-close","logit-choice-waiting","logit-choice-sign","logit-choice-proportion","logit-choice-invisible","logit-choice-sampled","logit-choice-coach","logit-random-idea","logit-random-dial","logit-random-people","logit-random-inversion","logit-random-invert","logit-random-market","logit-random-cocoa","logit-random-hidden","logit-random-evidence","logit-random-merger","logit-calibration-idea","logit-calibration-dial","logit-calibration-curve","logit-calibration-separation","logit-calibration-firth","logit-calibration-threshold","logit-calibration-moved","logit-calibration-doubled","logit-calibration-loan","logit-calibration-rare","logit-calibration-charges","logit-calibration-balanced"],"gmm":["gmm-moments-01","gmm-moments-02","gmm-moments-03","gmm-moments-04","gmm-moments-05","gmm-moments-06","gmm-moments-07","gmm-moments-08","gmm-iv-01","gmm-iv-02","gmm-iv-03","gmm-iv-04","gmm-iv-05","gmm-iv-06","gmm-iv-07","gmm-iv-08","gmm-overid-01","gmm-overid-02","gmm-overid-03","gmm-overid-04","gmm-overid-05","gmm-overid-06","gmm-overid-07","gmm-overid-08","gmm-overid-09","gmm-efficient-01","gmm-efficient-02","gmm-efficient-03","gmm-efficient-04","gmm-efficient-05","gmm-efficient-06","gmm-efficient-07","gmm-efficient-08","gmm-weak-idea","gmm-weak-dial","gmm-weak-set","gmm-weak-savers","gmm-weak-mirror","gmm-weak-update","gmm-weak-short","gmm-weak-slope","gmm-weak-reasons","gmm-weak-referee","gmm-pricing-kernel","gmm-pricing-cup","gmm-pricing-puzzle","gmm-pricing-ninety","gmm-pricing-quiet","gmm-pricing-enter","gmm-pricing-judge","gmm-pricing-fund","gmm-pricing-least","gmm-pricing-wild","gmm-pricing-consultant","gmm-simulation-idea","gmm-simulation-dial","gmm-simulation-sees","gmm-simulation-shops","gmm-simulation-twice","gmm-simulation-memory","gmm-simulation-shaking","gmm-simulation-cost","gmm-simulation-wrong","gmm-simulation-grocer"],"foundations":["foundations-probability-guide","foundations-probability-lab","foundations-probability-worked","foundations-probability-challenge","foundations-probability-case","foundations-probability-match","foundations-sampling-guide","foundations-sampling-lab","foundations-sampling-worked","foundations-sampling-challenge","foundations-sampling-case","foundations-sampling-match","foundations-estimators-guide","foundations-estimators-lab","foundations-estimators-worked","foundations-estimators-challenge","foundations-estimators-case","foundations-estimators-match","foundations-asymptotics-guide","foundations-asymptotics-lab","foundations-asymptotics-worked","foundations-asymptotics-challenge","foundations-asymptotics-case","foundations-asymptotics-match","foundations-asymptotics-checkpoint","foundations-simulation-bootstrap-guide","foundations-simulation-bootstrap-lab","foundations-simulation-bootstrap-worked","foundations-simulation-bootstrap-challenge","foundations-simulation-bootstrap-case","foundations-simulation-bootstrap-match","foundations-simulation-bootstrap-checkpoint","foundations-testing-pvalue","foundations-testing-gate","foundations-testing-many","foundations-testing-search","foundations-testing-rule","foundations-testing-practice","foundations-testing-again","foundations-testing-true","foundations-testing-keeps","foundations-testing-breakfast","foundations-influence-average","foundations-influence-pull","foundations-influence-delta","foundations-influence-dropping","foundations-influence-sandwich","foundations-influence-practice","foundations-influence-large","foundations-influence-percent","foundations-influence-ordinary","foundations-influence-two"],"mle":["mle-likelihood-guide","mle-likelihood-lab","mle-likelihood-worked","mle-likelihood-challenge","mle-likelihood-case","mle-likelihood-match","mle-score-information-guide","mle-score-information-lab","mle-score-information-worked","mle-score-information-challenge","mle-score-information-case","mle-score-information-match","mle-identification-guide","mle-identification-lab","mle-identification-worked","mle-identification-challenge","mle-identification-case","mle-identification-match","mle-optimization-guide","mle-optimization-lab","mle-optimization-worked","mle-optimization-challenge","mle-optimization-case","mle-optimization-match","mle-optimization-checkpoint","mle-inference-comparison-guide","mle-inference-comparison-lab","mle-inference-comparison-worked","mle-inference-comparison-challenge","mle-inference-comparison-case","mle-inference-comparison-match","mle-inference-comparison-checkpoint","mle-latent-idea","mle-latent-dial","mle-latent-climb","mle-latent-growth","mle-latent-step","mle-latent-regimes","mle-latent-recessions","mle-latent-chance","mle-latent-hindsight","mle-latent-promise","mle-latent-second","mle-penalised-three","mle-penalised-rulers","mle-penalised-idea","mle-penalised-dial","mle-penalised-shrink","mle-penalised-unemployment","mle-penalised-leaveone","mle-penalised-after","mle-penalised-dice","mle-penalised-purpose","mle-penalised-zero","mle-penalised-traits"],"forecast":["forecast-transformations-guide","forecast-transformations-lab","forecast-transformations-worked","forecast-transformations-challenge","forecast-transformations-case","forecast-transformations-match","forecast-correlation-guide","forecast-correlation-lab","forecast-correlation-worked","forecast-correlation-challenge","forecast-correlation-case","forecast-correlation-match","forecast-arma-guide","forecast-arma-lab","forecast-arma-worked","forecast-arma-challenge","forecast-arma-case","forecast-arma-match","forecast-arima-guide","forecast-arima-lab","forecast-arima-worked","forecast-arima-challenge","forecast-arima-case","forecast-arima-match","forecast-arima-checkpoint","forecast-evaluation-guide","forecast-evaluation-lab","forecast-evaluation-worked","forecast-evaluation-challenge","forecast-evaluation-case","forecast-evaluation-match","forecast-evaluation-checkpoint","forecast-comparison-idea","forecast-comparison-dial","forecast-comparison-race","forecast-comparison-nested","forecast-comparison-lean","forecast-comparison-average","forecast-comparison-set","forecast-comparison-overlap","forecast-comparison-two","forecast-comparison-both","forecast-comparison-forty","forecast-distributions-idea","forecast-distributions-dial","forecast-distributions-calibration","forecast-distributions-fan","forecast-distributions-conformal","forecast-distributions-adapt","forecast-distributions-dilemma","forecast-distributions-valley","forecast-distributions-beds","forecast-distributions-enemy","forecast-distributions-river"],"coint":["coint-unit-roots-guide","coint-unit-roots-lab","coint-unit-roots-worked","coint-unit-roots-challenge","coint-unit-roots-case","coint-unit-roots-match","coint-engle-granger-guide","coint-engle-granger-lab","coint-engle-granger-worked","coint-engle-granger-challenge","coint-engle-granger-case","coint-engle-granger-match","coint-johansen-guide","coint-johansen-lab","coint-johansen-worked","coint-johansen-challenge","coint-johansen-case","coint-johansen-match","coint-vecm-guide","coint-vecm-lab","coint-vecm-worked","coint-vecm-challenge","coint-vecm-case","coint-vecm-match","coint-vecm-checkpoint","coint-state-space-guide","coint-state-space-lab","coint-state-space-worked","coint-state-space-challenge","coint-state-space-case","coint-state-space-match","coint-state-space-checkpoint","coint-trends-invented","coint-trends-lineup","coint-trends-stays","coint-trends-output","coint-trends-break","coint-trends-search","coint-trends-length","coint-trends-known","coint-trends-disguise","coint-trends-gap","coint-nowcast-edge","coint-nowcast-dial","coint-nowcast-factor","coint-nowcast-year","coint-nowcast-news","coint-nowcast-winter","coint-nowcast-split","coint-nowcast-bad","coint-nowcast-weight","coint-nowcast-honest","coint-nowcast-desk"],"financial":["financial-returns-guide","financial-returns-lab","financial-returns-worked","financial-returns-challenge","financial-returns-case","financial-returns-match","financial-volatility-guide","financial-volatility-lab","financial-volatility-worked","financial-volatility-challenge","financial-volatility-case","financial-volatility-match","financial-garch-guide","financial-garch-lab","financial-garch-worked","financial-garch-challenge","financial-garch-case","financial-garch-match","financial-tail-risk-guide","financial-tail-risk-lab","financial-tail-risk-worked","financial-tail-risk-challenge","financial-tail-risk-case","financial-tail-risk-match","financial-tail-risk-checkpoint","financial-factors-backtests-guide","financial-factors-backtests-lab","financial-factors-backtests-worked","financial-factors-backtests-challenge","financial-factors-backtests-case","financial-factors-backtests-match","financial-factors-backtests-checkpoint","financial-realised-idea","financial-realised-dial","financial-realised-noise","financial-realised-alarm","financial-realised-judge","financial-realised-har","financial-realised-leap","financial-realised-speeds","financial-realised-year","financial-realised-fair","financial-realised-desk","financial-dependence-tail","financial-dependence-quiet","financial-dependence-copula","financial-dependence-dial","financial-dependence-crash","financial-dependence-clouds","financial-dependence-corner","financial-dependence-level","financial-dependence-zero","financial-dependence-shape","financial-dependence-funds"],"design":["design-experiment-tea","design-experiment-shuffle","design-experiment-balance","design-experiment-arms","design-experiment-flip","design-experiment-leavers","design-experiment-cut","design-experiment-power","design-experiment-null","design-experiment-cups","design-experiment-unlucky","design-experiment-copy","design-experiment-nurse","design-jump-line","design-jump-dial","design-jump-window","design-jump-scholarship","design-jump-far","design-jump-votes","design-jump-minister","design-jump-half","design-jump-alike","design-jump-prize","design-proof-teacher","design-proof-hand","design-proof-checks","design-proof-fuzzy","design-proof-ratio","design-proof-kink","design-proof-steps","design-proof-heap","design-proof-letter","design-proof-smooth","design-proof-loans","design-synthetic-ghost","design-synthetic-decree","design-synthetic-dial","design-synthetic-placebo","design-synthetic-rank","design-synthetic-when","design-synthetic-hull","design-synthetic-nineteen","design-synthetic-glove","design-synthetic-toll","design-sdid-product","design-sdid-dial","design-sdid-race","design-sdid-correct","design-sdid-conformal","design-sdid-years","design-sdid-met","design-sdid-sides","design-sdid-either","design-sdid-breakfast"],"causalml":["causalml-selection-idea","causalml-selection-dial","causalml-selection-twice","causalml-selection-corner","causalml-selection-sparse","causalml-selection-schools","causalml-selection-write","causalml-selection-cost","causalml-selection-menu","causalml-selection-exports","causalml-orthogonal-floor","causalml-orthogonal-dial","causalml-orthogonal-seen","causalml-orthogonal-forest","causalml-orthogonal-fold","causalml-orthogonal-twelve","causalml-orthogonal-limits","causalml-orthogonal-marriage","causalml-orthogonal-price","causalml-orthogonal-repair","causalml-orthogonal-home","causalml-robust-overlap","causalml-robust-dial","causalml-robust-twice","causalml-robust-programme","causalml-robust-score","causalml-robust-balance","causalml-robust-best","causalml-robust-whose","causalml-robust-voices","causalml-robust-which","causalml-robust-minus","causalml-robust-visits","causalml-heterogeneity-honest","causalml-heterogeneity-dial","causalml-heterogeneity-tree","causalml-heterogeneity-learner","causalml-heterogeneity-forest","causalml-heterogeneity-test","causalml-heterogeneity-slope","causalml-heterogeneity-rand","causalml-heterogeneity-sixteen","causalml-heterogeneity-flat","causalml-heterogeneity-mail","causalml-policy-value","causalml-policy-dial","causalml-policy-rule","causalml-policy-old","causalml-policy-logs","causalml-policy-bandit","causalml-policy-letters","causalml-policy-bias","causalml-policy-goals","causalml-policy-portal"],"bayes":["bayes-belief-idea","bayes-belief-dial","bayes-belief-compromise","bayes-belief-growth","bayes-belief-interval","bayes-belief-edge","bayes-belief-next","bayes-belief-sentence","bayes-belief-worth","bayes-belief-peek","bayes-regression-idea","bayes-regression-states","bayes-regression-evidence","bayes-regression-dial","bayes-regression-record","bayes-regression-average","bayes-regression-scales","bayes-regression-odds","bayes-regression-million","bayes-regression-wider","bayes-regression-twins","bayes-sampling-walk","bayes-sampling-students","bayes-sampling-slope","bayes-sampling-dial","bayes-sampling-check","bayes-sampling-rhat","bayes-sampling-neck","bayes-sampling-funnel","bayes-sampling-ridge","bayes-sampling-bug","bayes-sampling-blind","bayes-sampling-report","bayes-hierarchy-table","bayes-hierarchy-dial","bayes-hierarchy-funnel","bayes-hierarchy-stein","bayes-hierarchy-teachers","bayes-hierarchy-rank","bayes-hierarchy-class","bayes-hierarchy-letter","bayes-hierarchy-which","bayes-hierarchy-repair","bayes-hierarchy-close","bayes-time-trend","bayes-time-dial","bayes-time-memory","bayes-time-volatility","bayes-time-days","bayes-time-decide","bayes-time-dyke","bayes-time-rewrite","bayes-time-half","bayes-time-average","bayes-time-forget","bayes-time-deflation"],"implied":["implied-volatility-parity","implied-volatility-line","implied-volatility-chain","implied-volatility-language","implied-volatility-solver","implied-volatility-early","implied-volatility-tree","implied-volatility-rent","implied-volatility-dear","implied-volatility-means","implied-volatility-free","implied-density-idea","implied-density-dial","implied-density-smooth","implied-density-chain","implied-density-arbitrage","implied-density-audit","implied-density-moments","implied-density-range","implied-density-screen","implied-density-calendar","implied-density-overnight","implied-premium-idea","implied-premium-dial","implied-premium-variance","implied-premium-strip","implied-premium-record","implied-premium-decades","implied-premium-floor","implied-premium-event","implied-premium-least","implied-premium-earnings","implied-premium-press","implied-premium-holds","implied-premium-fund","implied-dealers-hedge","implied-dealers-month","implied-dealers-demand","implied-dealers-gamma","implied-dealers-dial","implied-dealers-sign","implied-dealers-stale","implied-dealers-tenth","implied-dealers-still","implied-dealers-bad-day","implied-dealers-quiet","implied-dealers-ask","implied-dealers-check","implied-dealers-line","implied-signals-evidence","implied-signals-dial","implied-signals-cost","implied-signals-forty","implied-signals-rent","implied-signals-gate","implied-signals-size","implied-signals-halves","implied-signals-pay","implied-signals-blur","implied-signals-repeat","implied-signals-doubt","implied-signals-list","implied-signals-questions","implied-signals-flows"]};
  const points = {"ols":[5,10,10,15,10,5,10,15,15,5,10,10,15,20,20,5,10,15,10,20,5,10,5,10,20,5,10,15,20,20,15,5,10,10,5,5,5,20,15,20,20,15,5,10,10,5,20,5,5,15,20,15,15],"iv2sls":[5,5,10,10,15,15,5,5,10,10,15,15,10,20,5,5,10,10,15,15,15,10,5,5,10,10,10,15,15,20,15,5,10,5,10,20,5,15,20,10,20,15,5,10,5,20,5,5,10,15,20,15,15,5,10,5,20,5,5,10,15,20,20,15],"did":[5,5,10,10,15,15,5,5,10,10,15,15,10,5,5,10,10,15,15,10,20,5,5,10,10,15,15,15,20,5,10,5,10,5,20,15,20,10,15,5,5,10,5,20,10,5,10,15,20,15,15,15,5,10,5,10,5,20,10,15,20,10,15],"var":[5,5,10,10,15,15,20,5,10,10,10,15,15,15,5,10,10,10,15,15,15,10,5,10,10,10,15,15,10,20,5,10,5,10,10,20,5,15,20,20,15,5,10,10,5,20,10,15,20,20,15,5,10,20,5,10,10,15,20,15,15],"panel":[5,5,10,15,15,15,5,10,5,10,15,15,5,10,10,10,15,15,15,10,10,5,10,10,5,10,15,15,15,10,5,10,5,10,20,5,15,20,20,15,5,10,5,10,5,20,15,20,20,15,5,10,10,5,10,5,20,20,15,20,15],"logit":[5,5,10,10,15,15,10,5,5,10,10,15,15,10,15,5,5,10,10,15,15,20,20,20,5,5,10,10,15,15,15,10,5,10,10,5,20,10,15,20,20,10,15,5,10,10,5,20,10,15,20,20,15,5,10,10,5,10,5,20,15,20,10,20,15],"gmm":[5,5,10,10,15,15,15,20,5,5,10,10,10,15,15,15,5,5,10,10,10,15,15,10,20,5,5,10,10,15,15,15,10,5,10,5,10,20,5,15,20,20,15,5,10,5,10,10,20,5,15,20,10,15,5,10,5,10,5,20,15,20,10,15],"foundations":[5,10,10,20,15,15,5,10,10,20,15,15,5,10,10,20,15,15,5,10,10,20,15,15,15,5,10,10,20,15,15,15,5,10,5,10,20,5,15,20,20,15,5,10,5,10,20,5,15,20,10,15],"mle":[5,10,10,20,15,15,5,10,10,20,15,15,5,10,10,20,15,15,5,10,10,20,15,15,15,5,10,10,20,15,15,15,5,10,5,10,20,5,10,20,15,20,15,5,10,5,10,5,10,20,5,10,15,20,15],"forecast":[5,10,10,20,15,15,5,10,10,20,15,15,5,10,10,20,15,15,5,10,10,20,15,15,15,5,10,10,20,15,15,15,5,10,10,5,20,5,10,15,20,20,15,5,10,5,10,5,20,5,15,20,10,15],"coint":[5,10,10,20,15,15,5,10,10,20,15,15,5,10,10,20,15,15,5,10,10,20,15,15,15,5,10,10,20,15,15,15,5,10,5,10,5,20,20,15,10,15,5,10,5,10,5,10,20,15,20,20,15],"financial":[5,10,10,20,15,15,5,10,10,20,15,15,5,10,10,20,15,15,5,10,10,20,15,15,15,5,10,10,20,15,15,15,5,10,5,10,5,10,20,20,15,20,15,5,10,5,10,5,10,20,20,10,15,15],"design":[5,10,5,10,20,5,20,5,15,20,10,20,15,5,10,5,10,5,20,15,20,10,15,5,10,10,5,20,5,5,15,20,10,15,5,10,10,5,20,5,15,20,10,15,5,10,10,5,5,20,15,20,10,15],"causalml":[5,10,5,10,5,10,20,20,20,15,5,10,5,10,20,5,5,10,20,20,15,5,10,5,10,20,5,5,10,20,20,15,15,5,10,10,5,10,5,20,10,20,15,15,5,10,10,5,20,5,10,20,15,15],"bayes":[5,10,5,10,5,20,20,15,15,15,5,10,5,10,20,5,10,20,15,20,15,5,10,5,10,5,20,5,10,20,15,20,15,5,10,10,5,20,5,20,15,15,20,15,5,10,10,5,10,5,20,5,20,15,20,15],"implied":[5,10,10,5,20,5,10,20,15,20,15,5,10,5,10,5,20,5,20,15,10,15,5,10,5,20,5,10,5,5,20,20,15,20,15,5,10,5,5,10,5,10,20,5,20,20,15,20,15,5,10,5,10,5,20,5,10,20,20,15,20,15,15,5]};
  window.COURSE_STAGE_IDS = Object.freeze(Object.fromEntries(Object.entries(ids).map(([id, list]) => [id, Object.freeze(list)])));
  window.COURSE_STAGE_POINTS = Object.freeze(Object.fromEntries(Object.entries(points).map(([id, values]) => [id, Object.freeze(values)])));
})();

;
(() => {
  "use strict";

  const LEVEL_MIN = 0;
  const LEVEL_MAX = 5;
  const INTERVAL_DAYS = Object.freeze([1, 3, 7, 21, 60]);
  const MAX_COUNT = 1_000_000;
  const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
  const ATTEMPT_ID_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;
  const plainObject = (value) => !!value && typeof value === "object" && !Array.isArray(value);

  function safeCount(value) {
    const count = Number(value);
    return Number.isSafeInteger(count) && count >= 0 ? Math.min(MAX_COUNT, count) : 0;
  }

  function safeTimestamp(value) {
    const timestamp = Number(value);
    return Number.isSafeInteger(timestamp) && timestamp >= 0 ? timestamp : 0;
  }

  function normalizeAttemptId(value) {
    return typeof value === "string" && ATTEMPT_ID_PATTERN.test(value) ? value : null;
  }

  function normalizeDay(value) {
    if (typeof value !== "string") return null;
    const match = value.match(DAY_PATTERN);
    if (!match) return null;
    const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
    return value;
  }

  function requireDay(value) {
    const day = normalizeDay(value);
    if (!day) throw new TypeError("today must be a valid YYYY-MM-DD date");
    return day;
  }

  function addDays(value, count) {
    const day = requireDay(value);
    if (!Number.isSafeInteger(count)) throw new TypeError("count must be an integer");
    const date = new Date(`${day}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + count);
    return date.toISOString().slice(0, 10);
  }

  function normalizeRecord(value) {
    const source = plainObject(value) ? value : {};
    const rawLevel = Number(source.level);
    const level = Number.isInteger(rawLevel) && rawLevel >= LEVEL_MIN && rawLevel <= LEVEL_MAX ? rawLevel : LEVEL_MIN;
    const attempts = safeCount(source.attempts);
    const correct = Math.min(attempts, safeCount(source.correct));
    return {
      level,
      dueDay: normalizeDay(source.dueDay),
      attempts,
      correct,
      lastResult: typeof source.lastResult === "boolean" ? source.lastResult : null,
      lastAttemptId: normalizeAttemptId(source.lastAttemptId),
      updatedAt: safeTimestamp(source.updatedAt),
    };
  }

  function intervalForLevel(value) {
    const level = Number(value);
    if (!Number.isInteger(level) || level < LEVEL_MIN || level > LEVEL_MAX) {
      throw new TypeError("level must be an integer from 0 through 5");
    }
    return INTERVAL_DAYS[Math.max(1, level) - 1];
  }

  function applyMastery(record, options) {
    if (!plainObject(options) || typeof options.correct !== "boolean") {
      throw new TypeError("correct must be boolean");
    }
    if (options.hinted != null && typeof options.hinted !== "boolean") {
      throw new TypeError("hinted must be boolean");
    }
    if (options.attemptId != null && normalizeAttemptId(options.attemptId) == null) {
      throw new TypeError("attemptId is invalid");
    }
    if (options.updatedAt != null && safeTimestamp(options.updatedAt) !== options.updatedAt) {
      throw new TypeError("updatedAt must be a non-negative safe integer");
    }

    const previous = normalizeRecord(record);
    const today = requireDay(options.today);
    const attemptId = normalizeAttemptId(options.attemptId);
    if (attemptId && attemptId === previous.lastAttemptId) return previous;

    const hinted = options.hinted === true;
    let level;
    if (!options.correct) level = LEVEL_MIN;
    else if (hinted) level = Math.min(previous.level, 1);
    else level = Math.min(LEVEL_MAX, previous.level + 1);

    const attempts = Math.min(MAX_COUNT, previous.attempts + 1);
    const correct = Math.min(attempts, previous.correct + (options.correct ? 1 : 0));
    const updatedAt = options.updatedAt == null
      ? Date.parse(`${today}T00:00:00Z`)
      : options.updatedAt;

    return {
      level,
      dueDay: addDays(today, options.correct && !hinted ? intervalForLevel(level) : 1),
      attempts,
      correct,
      lastResult: options.correct,
      lastAttemptId: attemptId,
      updatedAt,
    };
  }

  const apply = applyMastery;
  const schedule = applyMastery;

  function isDue(record, today) {
    const value = normalizeRecord(record);
    if (value.attempts === 0) return false;
    const day = requireDay(today);
    return value.dueDay == null || value.dueDay <= day;
  }

  function bankItems(bank) {
    if (Array.isArray(bank)) return bank;
    return plainObject(bank) && Array.isArray(bank.items) ? bank.items : [];
  }

  function masteryItems(mastery) {
    if (!plainObject(mastery)) return {};
    return plainObject(mastery.items) ? mastery.items : mastery;
  }

  function completedStages(progress) {
    if (!plainObject(progress)) return new Map();
    const completed = new Map();
    for (const [course, value] of Object.entries(progress)) {
      if (!plainObject(value) || !Array.isArray(value.done)) continue;
      completed.set(course, new Set(value.done.filter((index) => Number.isSafeInteger(index) && index >= 0)));
    }
    return completed;
  }

  function courseId(item) {
    if (typeof item.courseId === "string" && item.courseId) return item.courseId;
    return typeof item.id === "string" ? item.id.split(":", 1)[0] : "";
  }

  function isCompleted(item, completed) {
    const course = courseId(item);
    return Number.isSafeInteger(item.stageIndex) && completed.get(course)?.has(item.stageIndex) === true;
  }

  function reviewCandidates(bank, mastery, progress, today) {
    const day = requireDay(today);
    const records = masteryItems(mastery);
    const completed = completedStages(progress);
    const seen = new Set();
    const candidates = [];

    for (const item of bankItems(bank)) {
      if (!plainObject(item) || typeof item.id !== "string" || !item.id || seen.has(item.id)) continue;
      seen.add(item.id);
      if (!isCompleted(item, completed)) continue;
      const record = normalizeRecord(Object.hasOwn(records, item.id) ? records[item.id] : null);
      candidates.push({
        item,
        record,
        due: record.attempts === 0 || record.dueDay == null || record.dueDay <= day,
        course: courseId(item),
      });
    }
    return candidates;
  }

  function dueCount(bank, mastery, progress, today) {
    return reviewCandidates(bank, mastery, progress, today).filter((candidate) => candidate.due).length;
  }

  function selectSession(bank, mastery, progress, today, limit = 5) {
    requireDay(today);
    if (!Number.isSafeInteger(limit) || limit < 0 || limit > 100) {
      throw new TypeError("limit must be an integer from 0 through 100");
    }
    if (limit === 0) return [];

    const candidates = reviewCandidates(bank, mastery, progress, today).filter((candidate) => candidate.due);
    candidates.sort((a, b) =>
      Number(b.due) - Number(a.due) ||
      a.record.level - b.record.level ||
      String(a.record.dueDay || "").localeCompare(String(b.record.dueDay || "")) ||
      a.item.id.localeCompare(b.item.id));

    const selected = [];
    const deferred = [];
    const perCourse = new Map();
    for (const candidate of candidates) {
      if (selected.length >= limit) break;
      const count = perCourse.get(candidate.course) || 0;
      if (count >= 2) {
        deferred.push(candidate);
        continue;
      }
      selected.push(candidate.item);
      perCourse.set(candidate.course, count + 1);
    }
    for (const candidate of deferred) {
      if (selected.length >= limit) break;
      selected.push(candidate.item);
    }
    return selected;
  }

  window.MasteryScheduler = Object.freeze({
    LEVEL_MIN,
    LEVEL_MAX,
    INTERVAL_DAYS,
    normalizeDay,
    addDays,
    normalizeRecord,
    intervalForLevel,
    apply,
    applyMastery,
    schedule,
    isDue,
    dueCount,
    selectSession,
  });
})();

;
(() => {
  "use strict";
  const LEVEL_MIN=0, LEVEL_MAX=5, INTERVAL_DAYS=Object.freeze([1,3,7,21,60]);
  const DAY=/^(\d{4})-(\d{2})-(\d{2})$/, ATTEMPT=/^[A-Za-z0-9._:-]{1,128}$/;
  const object=(value)=>!!value&&typeof value==="object"&&!Array.isArray(value);
  const count=(value)=>Number.isSafeInteger(Number(value))&&Number(value)>=0?Math.min(1000000,Number(value)):0;
  function normalizeDay(value){if(typeof value!=="string")return null;const match=value.match(DAY);if(!match)return null;const date=new Date(Date.UTC(Number(match[1]),Number(match[2])-1,Number(match[3])));return date.getUTCFullYear()===Number(match[1])&&date.getUTCMonth()===Number(match[2])-1&&date.getUTCDate()===Number(match[3])?value:null;}
  function addDays(value,amount){const day=normalizeDay(value);if(!day||!Number.isSafeInteger(amount))throw new TypeError("A valid day and integer interval are required");const date=new Date(`${day}T00:00:00Z`);date.setUTCDate(date.getUTCDate()+amount);return date.toISOString().slice(0,10);}
  function normalizeRecord(value){const source=object(value)?value:{},level=Number(source.level),attempts=count(source.attempts);return{level:Number.isInteger(level)&&level>=0&&level<=5?level:0,dueDay:normalizeDay(source.dueDay),attempts,correct:Math.min(attempts,count(source.correct)),lastResult:typeof source.lastResult==="boolean"?source.lastResult:null,lastAttemptId:typeof source.lastAttemptId==="string"&&ATTEMPT.test(source.lastAttemptId)?source.lastAttemptId:null,updatedAt:Number.isSafeInteger(Number(source.updatedAt))&&Number(source.updatedAt)>=0?Number(source.updatedAt):0};}
  function apply(record,options){if(!object(options)||typeof options.correct!=="boolean"||typeof options.hinted!=="boolean"||!normalizeDay(options.today))throw new TypeError("Invalid skill attempt");if(options.attemptId!=null&&(typeof options.attemptId!=="string"||!ATTEMPT.test(options.attemptId)))throw new TypeError("Invalid attempt id");const previous=normalizeRecord(record);if(options.attemptId&&previous.lastAttemptId===options.attemptId)return previous;const cleanCorrect=options.correct&&!options.hinted;const level=cleanCorrect?Math.min(5,previous.level+1):options.correct?previous.level:Math.max(0,previous.level-1);const interval=cleanCorrect?INTERVAL_DAYS[Math.max(1,level)-1]:1;const attempts=Math.min(1000000,previous.attempts+1);return{level,dueDay:addDays(options.today,interval),attempts,correct:Math.min(attempts,previous.correct+(options.correct?1:0)),lastResult:options.correct,lastAttemptId:options.attemptId||null,updatedAt:Number.isSafeInteger(options.updatedAt)&&options.updatedAt>=0?options.updatedAt:Date.parse(`${options.today}T00:00:00Z`)};}
  function selectWeakestSkills(skillIds,mastery,today,limit=3){if(!normalizeDay(today)||!Array.isArray(skillIds)||!Number.isInteger(limit)||limit<0||limit>20)throw new TypeError("Invalid challenge selection");const records=object(mastery)?mastery:{};return[...new Set(skillIds)].map((skillId)=>({skillId,record:normalizeRecord(records[skillId])})).filter(({record})=>record.attempts===0||record.dueDay==null||record.dueDay<=today).sort((a,b)=>a.record.level-b.record.level||String(a.record.dueDay||"").localeCompare(String(b.record.dueDay||""))||a.skillId.localeCompare(b.skillId)).slice(0,limit).map(({skillId})=>skillId);}
  window.SkillMasteryScheduler=Object.freeze({LEVEL_MIN,LEVEL_MAX,INTERVAL_DAYS,normalizeDay,addDays,normalizeRecord,apply,selectWeakestSkills});
})();

;
(() => {
  "use strict";

  const ANONYMOUS = "anonymous";
  const FORMAT_VERSION = 2;
  const KEYS = Object.freeze({

    progress: "iewt:progress",
    gamify: "iewt:gamify",
    progressPrefix: "iewt:progress:v2:",
    gamifyPrefix: "iewt:gamify:v2:",
    masteryPrefix: "iewt:mastery:v2:",
    masteryOutboxPrefix: "iewt:mastery-outbox:v2:",
    placementPrefix: "iewt:placement:v2:",
    syncPrefix: "iewt:sync:v2:",
    stableProgressPrefix: "iewt:progress:v3:",
    skillMasteryPrefix: "iewt:skill-mastery:v3:",
    skillOutboxPrefix: "iewt:skill-outbox:v3:",
    preferencesPrefix: "iewt:preferences:v3:",
    projectsPrefix: "iewt:projects:v3:",
    flowsWatchlistPrefix: "iewt:flows-watchlist:v1:",
    flowsBooksPrefix: "iewt:flows-books:v1:",
    skySeenPrefix: "iewt:sky-seen:v1:",
    flowsAsksPrefix: "iewt:flows-asks:v1:",
    activeOwner: "iewt:activeOwner",
    guideWidth: "iewt:guideW",
    legacyGuideWidth: "iewt:splitW",
  });
  const memory = new Map();

  const dirty = new Set();
  let activeOwner = ANONYMOUS;

  const plainObject = (value) => !!value && typeof value === "object" && !Array.isArray(value);
  const safeInteger = (value, fallback = 0, max = Number.MAX_SAFE_INTEGER) =>
    Number.isSafeInteger(Number(value)) && Number(value) >= 0 && Number(value) <= max ? Number(value) : fallback;

  function emit(name, detail) {
    if (typeof document === "undefined" || typeof document.dispatchEvent !== "function") return;
    if (typeof CustomEvent === "function") document.dispatchEvent(new CustomEvent(name, { detail }));
    else document.dispatchEvent(new Event(name));
  }

  function readRaw(key) {
    if (dirty.has(key)) return memory.get(key) ?? null;
    try {
      const value = localStorage.getItem(key);
      if (value != null) memory.set(key, value);
      return value != null ? value : memory.get(key) ?? null;
    } catch { return memory.get(key) ?? null; }
  }

  function writeRaw(key, value) {
    const text = String(value);
    memory.set(key, text);
    try { localStorage.setItem(key, text); dirty.delete(key); }
    catch { dirty.add(key);   }
  }

  function removeRaw(key) {
    memory.delete(key);
    try { localStorage.removeItem(key); dirty.delete(key); }
    catch { dirty.add(key);   }
  }

  function parseRaw(key) {
    const raw = readRaw(key);
    if (raw == null) return null;
    try { return JSON.parse(raw); }
    catch { return null; }
  }

  function normalizeOwner(value) {
    if (value == null || value === "" || value === ANONYMOUS) return ANONYMOUS;
    const id = String(value).trim();

    if (!id || id.length > 256 || !/^[A-Za-z0-9._:@-]+$/.test(id)) {
      throw new TypeError("Invalid learning-state owner");
    }
    return `user:${id}`;
  }

  function publicOwner(owner = activeOwner) {
    return owner === ANONYMOUS ? null : owner.slice("user:".length);
  }

  function scopedKey(kind, owner = activeOwner) {
    const prefix = kind === "progress" ? KEYS.progressPrefix :
      kind === "gamify" ? KEYS.gamifyPrefix :
      kind === "mastery" ? KEYS.masteryPrefix :
      kind === "masteryOutbox" ? KEYS.masteryOutboxPrefix :
      kind === "placement" ? KEYS.placementPrefix :
      kind === "stableProgress" ? KEYS.stableProgressPrefix :
      kind === "skillMastery" ? KEYS.skillMasteryPrefix :
      kind === "skillOutbox" ? KEYS.skillOutboxPrefix :
      kind === "preferences" ? KEYS.preferencesPrefix :
      kind === "projects" ? KEYS.projectsPrefix :
      kind === "flowsWatchlist" ? KEYS.flowsWatchlistPrefix :
      kind === "flowsBooks" ? KEYS.flowsBooksPrefix :
      kind === "skySeen" ? KEYS.skySeenPrefix : kind === "flowsAsks" ? KEYS.flowsAsksPrefix : KEYS.syncPrefix;
    return prefix + encodeURIComponent(owner);
  }

  const v3Kind = (kind) => ["stableProgress", "skillMastery", "skillOutbox", "preferences", "projects"].includes(kind);
  const flowsKind = (kind) => kind === "flowsWatchlist" || kind === "flowsBooks" || kind === "flowsAsks";
  const envelopeVersion = (kind) => flowsKind(kind) || kind === "skySeen" ? 1 : v3Kind(kind) ? 3 : FORMAT_VERSION;

  function cleanGeneration(value, fallback = null) {
    return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : fallback;
  }

  function readSync(owner = activeOwner) {
    const envelope = parseRaw(scopedKey("sync", owner));
    const generation = plainObject(envelope) && envelope.version === FORMAT_VERSION && envelope.owner === owner ?
      cleanGeneration(envelope.generation) : null;
    return generation == null ? writeSync(0, owner) : generation;
  }

  function writeSync(value, owner = activeOwner) {
    const generation = cleanGeneration(value);
    if (generation == null) throw new TypeError("Invalid learning-state generation");
    writeRaw(scopedKey("sync", owner), JSON.stringify({
      version: FORMAT_VERSION,
      owner,
      generation,
    }));
    return generation;
  }

  function topicLimit(id) {
    const topics = window.TOPIC_META || [];
    const meta = topics.find((topic) => topic.id === id);
    if (meta && Number.isInteger(meta.stages)) return meta.stages;
    return !topics.length && /^[a-z0-9_-]{1,64}$/.test(id) ? 10000 : 0;
  }

  function cleanProgress(value) {
    const source = plainObject(value) ? value : {};
    const clean = {};
    for (const [id, entry] of Object.entries(source)) {
      const limit = topicLimit(id);
      if (!limit || !plainObject(entry) || !Array.isArray(entry.done)) continue;
      const done = [...new Set(entry.done.filter((index) => Number.isInteger(index) && index >= 0 && index < limit))]
        .sort((a, b) => a - b);
      clean[id] = { done };
    }
    return clean;
  }

  function cleanStableProgress(value) {
    const source = plainObject(value) ? value : {};
    const catalogue = window.COURSE_STAGE_IDS || {};
    const clean = {};
    for (const [courseId, entry] of Object.entries(source)) {
      const allowed = Array.isArray(catalogue[courseId]) ? new Set(catalogue[courseId]) : null;
      if (!allowed || !plainObject(entry) || !Array.isArray(entry.done)) continue;
      const done = [...new Set(entry.done.filter((stageId) => typeof stageId === "string" && allowed.has(stageId)))];
      done.sort((a, b) => catalogue[courseId].indexOf(a) - catalogue[courseId].indexOf(b));
      clean[courseId] = { done };
    }
    return clean;
  }

  function normalizeDay(value) {
    if (value == null || value === "") return null;
    const match = String(value).match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (!match) return null;
    const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
    return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  function cleanGamify(value) {
    const source = plainObject(value) ? value : {};
    return {
      points: safeInteger(source.points),
      streak: safeInteger(source.streak, 0, 100000),
      last: normalizeDay(source.last),
    };
  }

  const validItemId = (value) => typeof value === "string" && /^[a-z0-9][a-z0-9:._-]{0,127}$/i.test(value);
  const validAttemptId = (value) => typeof value === "string" && /^[A-Za-z0-9._:-]{1,128}$/.test(value);

  function cleanMastery(value) {
    const source = plainObject(value) ? value : {};
    const clean = {};
    for (const [itemId, record] of Object.entries(source).slice(0, 1000)) {
      if (!validItemId(itemId) || !plainObject(record)) continue;
      const level = Number(record.level);
      const dueDay = normalizeDay(record.dueDay);
      if (!Number.isSafeInteger(level) || level < 0 || level > 5 || !dueDay) continue;
      const attempts = safeInteger(record.attempts, 0, 1000000);
      clean[itemId] = {
        level,
        dueDay,
        attempts,
        correct: Math.min(attempts, safeInteger(record.correct, 0, 1000000)),
        lastResult: typeof record.lastResult === "boolean" ? record.lastResult : null,
        lastAttemptId: validAttemptId(record.lastAttemptId) ? record.lastAttemptId : null,
        updatedAt: safeInteger(record.updatedAt),
      };
    }
    return clean;
  }

  function cleanMasteryOutbox(value) {
    if (!Array.isArray(value)) return [];
    const clean = [];
    const seen = new Set();
    for (const event of value.slice(-500)) {
      if (!plainObject(event) || !validItemId(event.itemId) || !validAttemptId(event.attemptId) || seen.has(event.attemptId)) continue;
      const day = normalizeDay(event.day);
      if (!day || typeof event.correct !== "boolean" || typeof event.hinted !== "boolean") continue;
      seen.add(event.attemptId);
      clean.push({
        attemptId: event.attemptId,
        itemId: event.itemId,
        correct: event.correct,
        hinted: event.hinted,
        day,
      });
    }
    return clean;
  }

  function cleanSkillOutbox(value) {
    if (!Array.isArray(value)) return [];
    const clean = [];
    const seen = new Set();
    for (const event of value.slice(-500)) {
      if (!plainObject(event) || !validItemId(event.skillId) || !validItemId(event.itemId) || !validAttemptId(event.attemptId) || seen.has(event.attemptId)) continue;
      const day = normalizeDay(event.day);
      if (!day || typeof event.correct !== "boolean" || typeof event.hinted !== "boolean") continue;
      seen.add(event.attemptId);
      clean.push({ attemptId: event.attemptId, skillId: event.skillId, itemId: event.itemId, correct: event.correct, hinted: event.hinted, day });
    }
    return clean;
  }

  const PROJECT_IDS = new Set(["macro-forecasting-desk", "fx-volatility-risk", "factor-pricing-lab"]);
  const PROJECT_MODES = new Set(["guided", "unguided"]);
  function cleanProjects(value) {
    const source = plainObject(value) ? value : {};
    const clean = {};
    for (const [projectId, entry] of Object.entries(source)) {
      if (!PROJECT_IDS.has(projectId) || !plainObject(entry) || !PROJECT_MODES.has(entry.mode) || !Array.isArray(entry.done)) continue;
      clean[projectId] = { mode: entry.mode, done: [...new Set(entry.done.filter((taskId) => typeof taskId === "string" && /^[a-z0-9-]{2,64}$/.test(taskId)))].slice(0, 24) };
    }
    return clean;
  }

  const PATH_IDS = new Set(["complete-core", "causal", "applied-micro", "time-series", "markets-risk"]);
  function cleanPreferences(value) {
    const source = plainObject(value) ? value : {};
    return {
      activePathId: PATH_IDS.has(source.activePathId) ? source.activePathId : "complete-core",
      sessionMinutes: [10, 20, 45].includes(Number(source.sessionMinutes)) ? Number(source.sessionMinutes) : 20,
      weeklyGoalMinutes: Number.isSafeInteger(Number(source.weeklyGoalMinutes)) && Number(source.weeklyGoalMinutes) >= 30 && Number(source.weeklyGoalMinutes) <= 1200 ? Number(source.weeklyGoalMinutes) : 120,
    };
  }

  const PLACEMENT_BANDS = new Set(["foundation", "applied", "advanced"]);
  const PLACEMENT_TOPICS = new Set(["ols", "iv2sls", "did", "var", "panel", "logit", "gmm"]);

  function cleanPlacement(value) {
    if (value == null) return null;
    if (!plainObject(value) || !PLACEMENT_BANDS.has(value.band) || !PLACEMENT_TOPICS.has(value.recommendedTopic)) return null;
    const score = Number(value.score);
    const total = Number(value.total);
    const completedDay = normalizeDay(value.completedDay);
    const expectedBand = score <= 6 ? "foundation" : score <= 11 ? "applied" : "advanced";
    const latestDay = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    if (!Number.isSafeInteger(score) || total !== 15 || score < 0 || score > total || !completedDay ||
        completedDay > latestDay || value.band !== expectedBand) {
      return null;
    }
    return { band: value.band, score, total, completedDay, recommendedTopic: value.recommendedTopic };
  }

  const FLOWS_TICKER = /^[A-Z][A-Z0-9.-]{0,9}$/;
  function cleanFlowsWatchlist(value) {
    const source = plainObject(value) ? value : {};
    const names = [];
    const seen = new Set();
    for (const raw of Array.isArray(source.names) ? source.names : []) {
      const name = typeof raw === "string" ? raw.trim().toUpperCase() : "";
      if (!FLOWS_TICKER.test(name) || seen.has(name)) continue;
      seen.add(name);
      names.push(name);
      if (names.length === 200) break;
    }
    return { names: names.sort(), at: source.at == null ? null : safeInteger(source.at, null) };
  }

  function cleanFlowsBooks(value) {
    if (!plainObject(value) || !Array.isArray(value.books)) return null;
    const books = value.books.filter((b) => plainObject(b) && typeof b.n === "string" && Array.isArray(b.p)).slice(0, 5);
    return books.length ? { v: 1, at: Math.min(books.length - 1, safeInteger(value.at, 0)), books: books.map((b) => ({ n: b.n, p: b.p.filter(Array.isArray).slice(0, 200) })) } : null;
  }

  function cleanSkySeen(value) {
    if (!plainObject(value) || !plainObject(value.done) || !plainObject(value.level)) return null;
    const done = {};
    const level = {};
    for (const [courseId, marks] of Object.entries(value.done)) {
      const lessons = topicLimit(courseId);
      if (lessons && typeof marks === "string" && /^[01]+$/.test(marks)) done[courseId] = marks.slice(0, lessons);
    }
    for (const [skillId, held] of Object.entries(value.level).slice(0, 1000)) {
      if (validItemId(skillId) && Number.isInteger(held) && held >= 1 && held <= 5) level[skillId] = held;
    }
    return { done, level };
  }

  function cleanFlowsAsks(value) {
    const source = plainObject(value) && Array.isArray(value.asks) ? value.asks : [];
    return { v: 1, asks: source.filter((x) => plainObject(x) && typeof x.q === "string" && x.q.length > 0 && x.q.length <= 160).slice(0, 8) };
  }

  function cleanFor(kind, value) {
    if (kind === "skySeen") return cleanSkySeen(value);
    if (kind === "flowsWatchlist") return cleanFlowsWatchlist(value);
    if (kind === "flowsBooks") return cleanFlowsBooks(value);
    if (kind === "flowsAsks") return cleanFlowsAsks(value);
    if (kind === "progress") return cleanProgress(value);
    if (kind === "stableProgress") return cleanStableProgress(value);
    if (kind === "gamify") return cleanGamify(value);
    if (kind === "mastery" || kind === "skillMastery") return cleanMastery(value);
    if (kind === "placement") return cleanPlacement(value);
    if (kind === "skillOutbox") return cleanSkillOutbox(value);
    if (kind === "preferences") return cleanPreferences(value);
    if (kind === "projects") return cleanProjects(value);
    return cleanMasteryOutbox(value);
  }

  function emptyFor(kind) {
    if (["progress", "stableProgress", "mastery", "skillMastery", "projects"].includes(kind)) return {};
    if (kind === "masteryOutbox" || kind === "skillOutbox") return [];
    if (kind === "placement" || kind === "flowsBooks" || kind === "skySeen") return null;
    if (kind === "preferences") return cleanPreferences({});
    if (kind === "flowsWatchlist") return { names: [], at: null };
    if (kind === "flowsAsks") return { v: 1, asks: [] };
    return { points: 0, streak: 0, last: null };
  }

  function readScoped(kind, owner = activeOwner) {
    const envelope = parseRaw(scopedKey(kind, owner));
    if (plainObject(envelope) && envelope.version === envelopeVersion(kind) && envelope.owner === owner) {
      return cleanFor(kind, envelope.value);
    }

    const legacy = owner === ANONYMOUS && (kind === "progress" || kind === "gamify") ? parseRaw(KEYS[kind]) : null;
    const value = cleanFor(kind, legacy ?? emptyFor(kind));
    if (!flowsKind(kind) && kind !== "skySeen") writeScoped(kind, value, owner);
    return value;
  }

  function writeScoped(kind, value, owner = activeOwner) {
    const clean = cleanFor(kind, value);
    writeRaw(scopedKey(kind, owner), JSON.stringify({
      version: envelopeVersion(kind),
      owner,
      value: clean,
    }));

    if (owner === ANONYMOUS && (kind === "progress" || kind === "gamify")) writeRaw(KEYS[kind], JSON.stringify(clean));
    return clean;
  }

  function removeScoped(kind, owner = activeOwner) {
    removeRaw(scopedKey(kind, owner));
    if (owner === ANONYMOUS && (kind === "progress" || kind === "gamify")) removeRaw(KEYS[kind]);
  }

  function hasScopedState(owner) {
    return readRaw(scopedKey("progress", owner)) != null || readRaw(scopedKey("gamify", owner)) != null ||
      readRaw(scopedKey("mastery", owner)) != null || readRaw(scopedKey("masteryOutbox", owner)) != null ||
      readRaw(scopedKey("placement", owner)) != null || readRaw(scopedKey("stableProgress", owner)) != null ||
      readRaw(scopedKey("skillMastery", owner)) != null || readRaw(scopedKey("skillOutbox", owner)) != null ||
      readRaw(scopedKey("preferences", owner)) != null || readRaw(scopedKey("projects", owner)) != null ||
      readRaw(scopedKey("sync", owner)) != null;
  }

  function hasOwnerState(ownerId) {
    try { return hasScopedState(normalizeOwner(ownerId)); }
    catch { return false; }
  }

  function hasLearningState(progressValue, gamifyValue, masteryValue, masteryOutboxValue, placementValue, stableValue = {}, skillValue = {}, skillOutboxValue = [], projectValue = {}) {
    return Object.values(progressValue).some((entry) => Array.isArray(entry.done) && entry.done.length) ||
      gamifyValue.points > 0 || gamifyValue.streak > 0 || gamifyValue.last != null ||
      Object.keys(masteryValue).length > 0 || masteryOutboxValue.length > 0 || placementValue != null ||
      Object.values(stableValue).some((entry) => Array.isArray(entry.done) && entry.done.length) ||
      Object.keys(skillValue).length > 0 || skillOutboxValue.length > 0 || Object.keys(projectValue).length > 0;
  }

  function bindOwner(ownerId, options = {}) {
    const next = normalizeOwner(ownerId);
    const previous = activeOwner;
    const claimAnonymous = options.claimAnonymous !== false;

    if (next !== ANONYMOUS && next !== previous && claimAnonymous && !hasScopedState(next)) {
      const anonymousProgress = readScoped("progress", ANONYMOUS);
      const anonymousGamify = readScoped("gamify", ANONYMOUS);
      const anonymousMastery = readScoped("mastery", ANONYMOUS);
      const anonymousMasteryOutbox = readScoped("masteryOutbox", ANONYMOUS);
      const anonymousPlacement = readScoped("placement", ANONYMOUS);
      const anonymousStableProgress = readScoped("stableProgress", ANONYMOUS);
      const anonymousSkillMastery = readScoped("skillMastery", ANONYMOUS);
      const anonymousSkillOutbox = readScoped("skillOutbox", ANONYMOUS);
      const anonymousProjects = readScoped("projects", ANONYMOUS);
      const anonymousPreferences = readScoped("preferences", ANONYMOUS);
      const anonymousSky = readScoped("skySeen", ANONYMOUS);
      if (hasLearningState(anonymousProgress, anonymousGamify, anonymousMastery, anonymousMasteryOutbox, anonymousPlacement, anonymousStableProgress, anonymousSkillMastery, anonymousSkillOutbox, anonymousProjects)) {
        writeScoped("progress", anonymousProgress, next);
        writeScoped("gamify", anonymousGamify, next);
        writeScoped("mastery", anonymousMastery, next);
        writeScoped("masteryOutbox", anonymousMasteryOutbox, next);
        writeScoped("placement", anonymousPlacement, next);
        writeScoped("stableProgress", anonymousStableProgress, next);
        writeScoped("skillMastery", anonymousSkillMastery, next);
        writeScoped("skillOutbox", anonymousSkillOutbox, next);
        writeScoped("projects", anonymousProjects, next);
        writeScoped("preferences", anonymousPreferences, next);
        if (anonymousSky) writeScoped("skySeen", anonymousSky, next);
        removeScoped("progress", ANONYMOUS);
        removeScoped("gamify", ANONYMOUS);
        removeScoped("mastery", ANONYMOUS);
        removeScoped("masteryOutbox", ANONYMOUS);
        removeScoped("placement", ANONYMOUS);
        removeScoped("stableProgress", ANONYMOUS);
        removeScoped("skillMastery", ANONYMOUS);
        removeScoped("skillOutbox", ANONYMOUS);
        removeScoped("projects", ANONYMOUS);
        removeScoped("preferences", ANONYMOUS);
        removeScoped("skySeen", ANONYMOUS);
      } else if (JSON.stringify(anonymousPreferences) !== JSON.stringify(cleanPreferences({}))) {
        writeScoped("preferences", anonymousPreferences, next);
        removeScoped("preferences", ANONYMOUS);
      }
    }

    activeOwner = next;
    if (options.announce === true) writeRaw(KEYS.activeOwner, next);
    if (next !== previous) {
      emit("iewt:owner-changed", {
        owner: publicOwner(next),
        previousOwner: publicOwner(previous),
        anonymous: next === ANONYMOUS,
      });
    }
    return publicOwner(next);
  }

  function ownerFromMarker(value) {
    if (value === ANONYMOUS) return null;
    if (typeof value === "string" && value.startsWith("user:") && value.length <= 261) return publicOwner(value);
    return undefined;
  }

  function announcedOwner() {
    return ownerFromMarker(readRaw(KEYS.activeOwner));
  }

  function ownerMatches(ownerId) {
    let expected;
    try { expected = normalizeOwner(ownerId); }
    catch { return false; }
    if (expected !== activeOwner) return false;
    const announced = readRaw(KEYS.activeOwner);
    return announced == null || announced === expected;
  }

  function progress() {
    const clean = readScoped("progress");
    return writeScoped("progress", clean);
  }

  function setProgress(value) {
    return writeScoped("progress", value);
  }

  function stableFromLegacy(value = progress()) {
    const ids = window.COURSE_STAGE_IDS || {};
    const migrated = {};
    for (const [courseId, entry] of Object.entries(value || {})) {
      if (!Array.isArray(ids[courseId]) || !Array.isArray(entry && entry.done)) continue;
      migrated[courseId] = { done: entry.done.map((index) => ids[courseId][index]).filter((stageId) => typeof stageId === "string") };
    }
    return cleanStableProgress(migrated);
  }

  function stableProgress() {
    let clean = readScoped("stableProgress");
    if (!Object.values(clean).some((entry) => entry.done.length)) {
      const migrated = stableFromLegacy();
      if (Object.values(migrated).some((entry) => entry.done.length)) clean = writeScoped("stableProgress", migrated);
    }
    return writeScoped("stableProgress", clean);
  }

  function setStableProgress(value) {
    return writeScoped("stableProgress", value);
  }

  function gamify() {
    const clean = readScoped("gamify");
    return writeScoped("gamify", clean);
  }

  function setGamify(value) {
    return writeScoped("gamify", value);
  }

  function mastery() {
    const clean = readScoped("mastery");
    return writeScoped("mastery", clean);
  }

  function setMastery(value) {
    return writeScoped("mastery", value);
  }

  function masteryOutbox() {
    const clean = readScoped("masteryOutbox");
    return writeScoped("masteryOutbox", clean);
  }

  function setMasteryOutbox(value) {
    return writeScoped("masteryOutbox", value);
  }

  function queueMasteryAttempt(event) {
    const pending = masteryOutbox();
    if (!pending.some((entry) => entry.attemptId === event.attemptId)) pending.push(event);
    return setMasteryOutbox(pending);
  }

  function removeMasteryAttempt(attemptId) {
    return setMasteryOutbox(masteryOutbox().filter((event) => event.attemptId !== attemptId));
  }

  function skillMastery() {
    return writeScoped("skillMastery", readScoped("skillMastery"));
  }

  function setSkillMastery(value) {
    return writeScoped("skillMastery", value);
  }

  function skillOutbox() {
    return writeScoped("skillOutbox", readScoped("skillOutbox"));
  }

  function setSkillOutbox(value) {
    return writeScoped("skillOutbox", value);
  }

  function queueSkillAttempt(event) {
    const pending = skillOutbox();
    if (!pending.some((entry) => entry.attemptId === event.attemptId)) pending.push(event);
    return setSkillOutbox(pending);
  }

  function removeSkillAttempt(attemptId) {
    return setSkillOutbox(skillOutbox().filter((event) => event.attemptId !== attemptId));
  }

  function preferences() {
    return writeScoped("preferences", readScoped("preferences"));
  }

  function setPreferences(value) {
    return writeScoped("preferences", value);
  }

  function projects() {
    return writeScoped("projects", readScoped("projects"));
  }

  function setProjects(value) {
    return writeScoped("projects", value);
  }

  function skySeen() {
    return readScoped("skySeen");
  }

  function setSkySeen(value) {
    return writeScoped("skySeen", value);
  }

  function placement() {
    const clean = readScoped("placement");
    return writeScoped("placement", clean);
  }

  function setPlacement(value) {
    return writeScoped("placement", value);
  }

  function flowsOwner(ownerId) {
    const owner = normalizeOwner(ownerId);
    if (owner === ANONYMOUS) throw new TypeError("A watchlist belongs to a signed-in member");
    return owner;
  }

  function flowsWatchlist(ownerId) {
    return readScoped("flowsWatchlist", flowsOwner(ownerId));
  }

  function setFlowsWatchlist(ownerId, value) {
    return writeScoped("flowsWatchlist", value, flowsOwner(ownerId));
  }

  function clearFlowsWatchlist(ownerId) {
    removeScoped("flowsWatchlist", flowsOwner(ownerId));
  }

  function flowsWatchlistSaved(ownerId) {
    const owner = flowsOwner(ownerId);
    const key = scopedKey("flowsWatchlist", owner);
    const namesIn = (raw) => {
      if (raw == null) return [];
      try {
        const envelope = JSON.parse(raw);
        return plainObject(envelope) && envelope.version === 1 && envelope.owner === owner ? cleanFlowsWatchlist(envelope.value).names : null;
      } catch { return null; }
    };
    let stored;
    try { stored = localStorage.getItem(key); } catch { return false; }
    const held = namesIn(memory.get(key));
    const kept = namesIn(stored);
    return held !== null && kept !== null && held.length === kept.length && held.every((name, i) => name === kept[i]);
  }

  function flowsBooks(ownerId) {
    return readScoped("flowsBooks", flowsOwner(ownerId));
  }

  function setFlowsBooks(ownerId, value) {
    return writeScoped("flowsBooks", value, flowsOwner(ownerId));
  }

  function clearFlowsBooks(ownerId) {
    removeScoped("flowsBooks", flowsOwner(ownerId));
  }

  function flowsBooksSaved(ownerId) {
    const key = scopedKey("flowsBooks", flowsOwner(ownerId));
    try { return localStorage.getItem(key) === (memory.get(key) ?? null); } catch { return false; }
  }

  function flowsAsks(ownerId) {
    return readScoped("flowsAsks", flowsOwner(ownerId));
  }

  function setFlowsAsks(ownerId, value) {
    return writeScoped("flowsAsks", value, flowsOwner(ownerId));
  }

  function clearFlowsAsks(ownerId) {
    removeScoped("flowsAsks", flowsOwner(ownerId));
  }

  function flowsAsksSaved(ownerId) {
    const key = scopedKey("flowsAsks", flowsOwner(ownerId));
    try { return localStorage.getItem(key) === (memory.get(key) ?? null); } catch { return false; }
  }

  function onScoped(kind, ownerId, handler) {
    const key = scopedKey(kind, flowsOwner(ownerId));
    const listener = (event) => { if (event.key === key || event.key === null) handler(); };
    window.addEventListener("storage", listener);
    return () => window.removeEventListener("storage", listener);
  }

  const onFlowsWatchlist = (ownerId, handler) => onScoped("flowsWatchlist", ownerId, handler);
  const onFlowsBooks = (ownerId, handler) => onScoped("flowsBooks", ownerId, handler);

  function syncGeneration(ownerId = publicOwner()) {
    return readSync(normalizeOwner(ownerId));
  }

  function setSyncGeneration(value, ownerId = publicOwner()) {
    return writeSync(value, normalizeOwner(ownerId));
  }

  function resetLearning(ownerId = publicOwner(), options = {}) {
    const owner = normalizeOwner(ownerId);
    const generation = options.generation == null ? readSync(owner) : cleanGeneration(options.generation);
    if (generation == null) throw new TypeError("Invalid learning-state generation");
    removeScoped("progress", owner);
    removeScoped("gamify", owner);
    removeScoped("mastery", owner);
    removeScoped("masteryOutbox", owner);
    removeScoped("placement", owner);
    removeScoped("stableProgress", owner);
    removeScoped("skillMastery", owner);
    removeScoped("skillOutbox", owner);
    removeScoped("projects", owner);
    removeScoped("skySeen", owner);

    const cleanProgress = writeScoped("progress", {}, owner);
    const cleanGamify = writeScoped("gamify", emptyFor("gamify"), owner);
    const cleanMastery = writeScoped("mastery", {}, owner);
    const cleanMasteryOutbox = writeScoped("masteryOutbox", [], owner);
    const cleanPlacementState = writeScoped("placement", null, owner);
    const cleanStableProgress = writeScoped("stableProgress", {}, owner);
    const cleanSkillMastery = writeScoped("skillMastery", {}, owner);
    const cleanSkillOutbox = writeScoped("skillOutbox", [], owner);
    const cleanProjects = writeScoped("projects", {}, owner);
    writeSync(generation, owner);
    if (options.announce !== false) {
      emit("iewt:storage-reset", { owner: publicOwner(owner), anonymous: owner === ANONYMOUS, generation });
    }
    return { progress: cleanProgress, stableProgress: cleanStableProgress, gamify: cleanGamify, mastery: cleanMastery, masteryOutbox: cleanMasteryOutbox, skillMastery: cleanSkillMastery, skillOutbox: cleanSkillOutbox, projects: cleanProjects, placement: cleanPlacementState, generation };
  }

  function removeAnonymousProgress(model, indexes) {
    if (typeof model !== "string" || !Array.isArray(indexes)) return readScoped("progress", ANONYMOUS);
    const removed = new Set(indexes.filter((index) => Number.isInteger(index) && index >= 0));
    const value = readScoped("progress", ANONYMOUS);
    if (value[model] && Array.isArray(value[model].done)) {
      const done = value[model].done.filter((index) => !removed.has(index));
      if (done.length) value[model] = { done };
      else delete value[model];
    }
    return writeScoped("progress", value, ANONYMOUS);
  }

  function removeAnonymousStableProgress(courseId, stageIds) {
    if (typeof courseId !== "string" || !Array.isArray(stageIds)) return readScoped("stableProgress", ANONYMOUS);
    const removed = new Set(stageIds.filter((stageId) => typeof stageId === "string"));
    const value = readScoped("stableProgress", ANONYMOUS);
    if (value[courseId] && Array.isArray(value[courseId].done)) {
      const done = value[courseId].done.filter((stageId) => !removed.has(stageId));
      if (done.length) value[courseId] = { done };
      else delete value[courseId];
    }
    return writeScoped("stableProgress", value, ANONYMOUS);
  }

  function setAnonymousGamify(value) {
    return writeScoped("gamify", value, ANONYMOUS);
  }

  function guideWidth() {
    let value = Number(readRaw(KEYS.guideWidth));
    if (!(value >= 25 && value <= 72)) value = Number(readRaw(KEYS.legacyGuideWidth));
    if (!(value >= 25 && value <= 72)) return null;
    writeRaw(KEYS.guideWidth, value.toFixed(1));
    removeRaw(KEYS.legacyGuideWidth);
    return value;
  }

  function setGuideWidth(value) {
    const width = Math.max(25, Math.min(72, Number(value)));
    if (!Number.isFinite(width)) return null;
    writeRaw(KEYS.guideWidth, width.toFixed(1));
    removeRaw(KEYS.legacyGuideWidth);
    return width;
  }

  if (typeof window.addEventListener === "function") {
    window.addEventListener("storage", (event) => {
      if (event.key !== KEYS.activeOwner || event.newValue === activeOwner) return;

      if (event.newValue == null) memory.delete(KEYS.activeOwner);
      else memory.set(KEYS.activeOwner, event.newValue);
      dirty.delete(KEYS.activeOwner);
      emit("iewt:owner-external", { owner: ownerFromMarker(event.newValue) });
    });
  }

  window.IEWTStorage = Object.freeze({
    KEYS,
    owner: () => publicOwner(),
    announcedOwner,
    ownerMatches,
    hasOwnerState,
    bindOwner,
    setOwner: bindOwner,
    progress,
    setProgress,
    stableProgress,
    setStableProgress,
    stableFromLegacy,
    gamify,
    setGamify,
    mastery,
    setMastery,
    masteryOutbox,
    setMasteryOutbox,
    queueMasteryAttempt,
    removeMasteryAttempt,
    skillMastery,
    setSkillMastery,
    skillOutbox,
    setSkillOutbox,
    queueSkillAttempt,
    removeSkillAttempt,
    preferences,
    setPreferences,
    projects,
    setProjects,
    flowsWatchlist,
    setFlowsWatchlist,
    clearFlowsWatchlist,
    flowsWatchlistSaved,
    onFlowsWatchlist,
    flowsBooks,
    setFlowsBooks,
    clearFlowsBooks,
    flowsBooksSaved,
    onFlowsBooks,
    flowsAsks,
    setFlowsAsks,
    clearFlowsAsks,
    flowsAsksSaved,
    placement,
    setPlacement,
    skySeen,
    setSkySeen,
    syncGeneration,
    setSyncGeneration,
    resetLearning,
    removeAnonymousProgress,
    removeAnonymousStableProgress,
    setAnonymousGamify,
    guideWidth,
    setGuideWidth,
    normalizeDay,
  });
})();

;
(() => {
  "use strict";
  const store = window.IEWTStorage;
  const write = (state) => store.setGamify(state);
  const day = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  let remotePointFloor = 0;

  function emit(name, detail) {
    if (typeof CustomEvent === "function") document.dispatchEvent(new CustomEvent(name, { detail }));
    else document.dispatchEvent(new Event(name));
  }

  function derivedPoints() {
    const manifest = window.COURSE_STAGE_POINTS;
    if (!manifest || typeof manifest !== "object") return null;
    let total = 0;
    const progress = store.progress();
    for (const [model, value] of Object.entries(progress)) {
      if (!Object.hasOwn(manifest, model) || !Array.isArray(value && value.done)) continue;
      const weights = manifest[model];
      for (const index of new Set(value.done)) {
        if (Number.isInteger(index) && index >= 0 && index < weights.length) total += weights[index];
      }
    }
    return total;
  }

  function read() {
    const state = store.gamify();
    const points = derivedPoints();
    const reconciled = points == null ? state.points : Math.max(points, remotePointFloor);
    if (state.points !== reconciled) {
      state.points = reconciled;
      return write(state);
    }
    return state;
  }

  const Gamify = {
    get() { return read(); },
    award(points) {
      const delta = Number(points);
      if (!Number.isSafeInteger(delta) || delta <= 0) return read();
      const s = store.gamify();
      const prevStreak = s.streak || 0;
      const exact = derivedPoints();
      s.points = exact == null ? Math.min(Number.MAX_SAFE_INTEGER, (s.points || 0) + delta) : Math.max(exact, remotePointFloor);
      const today = day(new Date());
      if (s.last !== today) {
        const y = new Date(); y.setDate(y.getDate() - 1);
        s.streak = (s.last === day(y)) ? Math.min(100000, (s.streak || 0) + 1) : 1;
        s.last = today;
      }
      write(s); this.paint();
      if ((s.streak || 0) > prevStreak && window.FX && window.FX.streakUp) {
        document.querySelectorAll("[data-gamify] .gstreak").forEach((el) => window.FX.streakUp(el));
      }
      if (window.Auth && typeof window.Auth.pushStats === "function") void window.Auth.pushStats(s);
      return s;
    },

    touch() {
      const s = read();
      const today = day(new Date());
      if (s.last === today) { this.paint(); return s; }
      const previous = s.streak || 0;
      const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
      s.streak = s.last === day(yesterday) ? Math.min(100000, previous + 1) : 1;
      s.last = today;
      write(s);
      this.paint();
      if (s.streak > previous && window.FX && window.FX.streakUp) {
        document.querySelectorAll("[data-gamify] .gstreak").forEach((el) => window.FX.streakUp(el));
      }
      if (window.Auth && typeof window.Auth.pushStats === "function") void window.Auth.pushStats(s);
      return s;
    },

    merge(s, options = {}) {
      const c = read();
      const remote = s && typeof s === "object" ? s : {};
      const remoteLast = store.normalizeDay(remote.last);
      const localLast = store.normalizeDay(c.last);
      const remotePoints = Number.isSafeInteger(remote.points) && remote.points >= 0 ? remote.points : 0;
      if (options.progressComplete === true) remotePointFloor = 0;
      else if (options.progressComplete === false) remotePointFloor = Math.max(remotePointFloor, remotePoints);
      const exact = derivedPoints();
      const latest = !localLast || (remoteLast && remoteLast > localLast) ? "remote" :
        !remoteLast || localLast > remoteLast ? "local" : "same";
      const streak = latest === "remote" ? remote.streak : latest === "local" ? c.streak : Math.max(c.streak || 0, remote.streak || 0);
      write({
        points: exact == null ? Math.max(c.points || 0, remotePoints) : Math.max(exact, remotePointFloor),
        streak: Number(streak) || 0,
        last: latest === "remote" ? remoteLast : localLast || remoteLast,
      });
      this.paint();
    },

    reset(options = {}) {
      remotePointFloor = 0;
      if (options.storageAlreadyCleared !== true) {
        write({ points: 0, streak: 0, last: null });
      }
      this.paint();
      const state = read();
      emit("iewt:gamify-reset", { state });
      return state;
    },
    paint() {
      const s = read();
      const part = (name, count, one, many) => {
        const span = document.createElement("span"), figure = document.createElement("b");
        span.className = name; span.dataset.n = String(count); figure.textContent = String(count);
        span.append(figure, " " + (count === 1 ? one : many));
        return span;
      };
      document.querySelectorAll("[data-gamify]").forEach((el) => {
        el.replaceChildren(part("gpts", s.points || 0, "point", "points"), part("gstreak", s.streak || 0, "day in a row", "days in a row"));
      });
      if (window.FX && window.FX.setStreakState) {
        document.querySelectorAll("[data-gamify] .gstreak").forEach((el) => window.FX.setStreakState(el, (s.streak || 0) > 0 ? "lit" : "none"));
      }
    },
  };
  window.Gamify = Gamify;
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => Gamify.paint(), { once: true });
  }

  Gamify.paint();

  document.addEventListener("iewt:owner-changed", () => {
    remotePointFloor = 0;
    Gamify.paint();
  });
})();

;
(() => {
  "use strict";
  let user = null, backend = false;
  let authStatus = "checking", lastError = null;
  let mutationEpoch = 0, mutationTail = Promise.resolve();
  let resetting = false, resetPromise = null;
  const store = window.IEWTStorage;

  const bootAnonymousProgress = store.progress();
  const bootAnonymousGamify = store.gamify();
  const bootAnonymousStableProgress = store.stableProgress();
  let accountScopeExisted = false;
  let resolveReady;
  const ready = new Promise((resolve) => { resolveReady = resolve; });

  function emit(name, detail) {
    if (typeof CustomEvent === "function") document.dispatchEvent(new CustomEvent(name, { detail }));
    else document.dispatchEvent(new Event(name));
  }

  function setStatus(value, error = null) {
    authStatus = value;
    lastError = error;
    emit("iewt:auth-state", { status: value, user, error });
  }

  let toastEl;
  window.toast = (msg, ms = 4200) => {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.className = "toast";
      toastEl.setAttribute("role", "status");
      toastEl.setAttribute("aria-live", "polite");
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastEl._t);
    toastEl._t = setTimeout(() => toastEl.classList.remove("show"), ms);
  };

  async function getJSON(url, opts = {}) {
    const response = await fetch(url, { credentials: "same-origin", ...opts });
    const contentType = response.headers.get("content-type") || "";
    let value = null;
    if (contentType.includes("application/json")) {
      try { value = await response.json(); }
      catch {   }
    }
    if (!response.ok || value == null) {
      const error = new Error("request-failed");
      error.status = response.status;
      error.code = value && value.error && value.error.code ? value.error.code : "request_failed";
      const bodyGeneration = value && value.generation;
      const headerGeneration = response.headers.get("x-iewt-generation");
      error.generation = parseGeneration(bodyGeneration, parseGeneration(headerGeneration));
      throw error;
    }
    return value;
  }

  function ownerHeaders(owner, extra = {}) {
    return { ...extra, "X-IEWT-Owner": owner };
  }

  function parseGeneration(value, fallback = null) {
    if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) return value;
    if (typeof value === "string" && /^(0|[1-9]\d*)$/.test(value)) {
      const parsed = Number(value);
      if (Number.isSafeInteger(parsed)) return parsed;
    }
    return fallback;
  }

  function payloadGeneration(payload) {
    const generation = parseGeneration(payload && payload.generation);
    if (generation == null) {
      const error = new Error("invalid-generation");
      error.code = "invalid_generation";
      throw error;
    }
    return generation;
  }

  const putJSON = (url, body, owner, generation) => getJSON(url, {
    method: "PUT",
    headers: ownerHeaders(owner, {
      "Content-Type": "application/json",
      Accept: "application/json",
      "X-IEWT-Generation": String(generation),
    }),
    body: JSON.stringify(body),
  });

  const deleteProgress = (owner) => getJSON("/api/progress", {
    method: "DELETE",
    headers: ownerHeaders(owner, { Accept: "application/json" }),
  });

  const deletePlacement = (owner, generation) => getJSON("/api/placement", {
    method: "DELETE",
    headers: ownerHeaders(owner, {
      Accept: "application/json",
      "X-IEWT-Generation": String(generation),
    }),
  });

  function enqueue(operation) {
    const result = mutationTail.catch(() => undefined).then(operation);

    mutationTail = result.catch(() => undefined);
    return result;
  }

  function current(owner, epoch, allowReset = false) {
    return epoch === mutationEpoch && !!user && user.id === owner &&
      store.ownerMatches(owner) && (allowReset || !resetting);
  }

  function capturedOwnerActive(owner) {
    return owner == null ? !user && store.owner() == null :
      !!user && user.id === owner && store.ownerMatches(owner);
  }

  function replaceStaleGeneration(owner, generation, options = {}) {
    const localGeneration = store.syncGeneration(owner);
    if (generation < localGeneration) {
      const error = new Error("stale-generation-response");
      error.code = "stale_generation";
      throw error;
    }
    if (generation === localGeneration) return false;

    const active = capturedOwnerActive(owner);
    store.resetLearning(owner, { generation, announce: active });
    if (active && window.Gamify && typeof window.Gamify.reset === "function") {
      window.Gamify.reset({ storageAlreadyCleared: true });
    }
    if (options.invalidate === true) mutationEpoch++;
    if (active) {
      emit("iewt:progress-reset", { owner, generation, remote: true });
      emit("iewt:synced", { owner, progressComplete: true, statsComplete: true, masteryComplete: true, placementComplete: true, reset: true, remote: true });
    }
    return true;
  }

  function acceptGeneration(payload, owner) {
    const generation = payloadGeneration(payload);
    return { generation, replaced: replaceStaleGeneration(owner, generation) };
  }

  function handleGenerationConflict(error, owner) {
    const generation = parseGeneration(error && error.generation);
    if (!error || error.code !== "reset_required" || generation == null) return false;
    if (generation <= store.syncGeneration(owner)) return false;
    return replaceStaleGeneration(owner, generation, { invalidate: true });
  }

  function doneSet(value) {
    return new Set(Array.isArray(value && value.done) ?
      value.done.filter((index) => Number.isInteger(index) && index >= 0) : []);
  }

  function mergeLocalProgress(model, done) {
    if (typeof model !== "string" || !Array.isArray(done)) return null;
    const progress = store.progress();
    const union = new Set([...doneSet(progress[model]), ...doneSet({ done })]);
    progress[model] = { done: [...union].sort((a, b) => a - b) };
    const saved = store.setProgress(progress);
    return saved[model] && saved[model].done;
  }

  function followingDay(value) {
    const date = new Date(`${value}T00:00:00Z`);
    if (!Number.isFinite(date.getTime())) return null;
    date.setUTCDate(date.getUTCDate() + 1);
    return date.toISOString().slice(0, 10);
  }

  function mergeLocalActivity(stats) {
    const state = store.gamify();
    const activityDay = store.normalizeDay(stats && stats.last);
    const currentDay = store.normalizeDay(state.last);
    if (activityDay && (!currentDay || activityDay > currentDay)) {
      state.streak = currentDay && followingDay(currentDay) === activityDay ?
        Math.min(100000, (state.streak || 0) + 1) : 1;
      state.last = activityDay;
    }
    return store.setGamify(state);
  }

  function validMasteryItem(value) {
    return typeof value === "string" && /^[a-z0-9][a-z0-9:._-]{0,127}$/i.test(value);
  }

  function newAttemptId() {
    if (crypto && typeof crypto.randomUUID === "function") return crypto.randomUUID();
    const bytes = new Uint32Array(4);
    crypto.getRandomValues(bytes);
    return "r_" + [...bytes].map((value) => value.toString(36)).join("_");
  }

  function validAttemptId(value) {
    return typeof value === "string" && /^[A-Za-z0-9._:-]{1,128}$/.test(value);
  }

  function localDay() {
    const date = new Date();
    const local = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

    const max = new Date(Date.now() + 86400000);
    const utcMax = `${max.getUTCFullYear()}-${String(max.getUTCMonth() + 1).padStart(2, "0")}-${String(max.getUTCDate()).padStart(2, "0")}`;
    return local <= utcMax ? local : utcMax;
  }

  const PLACEMENT_BANDS = new Set(["foundation", "applied", "advanced"]);
  const PLACEMENT_TOPICS = new Set(["ols", "iv2sls", "did", "var", "panel", "logit", "gmm"]);

  function placementValue(value) {
    if (value == null) return null;
    if (!value || typeof value !== "object" || Array.isArray(value) ||
        !PLACEMENT_BANDS.has(value.band) || !PLACEMENT_TOPICS.has(value.recommendedTopic)) return undefined;
    const completedDay = store.normalizeDay(value.completedDay);
    const expectedBand = value.score <= 6 ? "foundation" : value.score <= 11 ? "applied" : "advanced";
    const latestDay = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    if (!Number.isSafeInteger(value.score) || value.total !== 15 || value.score < 0 || value.score > value.total ||
        value.band !== expectedBand || !completedDay || completedDay > latestDay) return undefined;
    return {
      band: value.band,
      score: value.score,
      total: value.total,
      completedDay,
      recommendedTopic: value.recommendedTopic,
    };
  }

  function saveMasteryRecord(itemId, record) {
    const mastery = store.mastery();
    mastery[itemId] = record;
    const saved = store.setMastery(mastery);
    if (!saved[itemId]) throw new Error("invalid-mastery-record");
    return saved[itemId];
  }

  function saveSkillRecord(skillId, record) {
    const mastery = store.skillMastery();
    mastery[skillId] = record;
    const saved = store.setSkillMastery(mastery);
    if (!saved[skillId]) throw new Error("invalid-skill-mastery-record");
    return saved[skillId];
  }

  const KEPT = {
    mastery: { key: "itemId", keep: (all) => store.setMastery(all), waiting: () => store.masteryOutbox(), rule: () => window.MasteryScheduler },
    skills: { key: "skillId", keep: (all) => store.setSkillMastery(all), waiting: () => store.skillOutbox(), rule: () => window.SkillMasteryScheduler },
  };
  function keepWaiting(kind, known) {
    const { key, keep, waiting, rule } = KEPT[kind], scheduler = rule(), all = { ...known };
    if (scheduler) for (const event of waiting()) all[event[key]] = scheduler.apply(all[event[key]] || null, { correct: event.correct, hinted: event.hinted, attemptId: event.attemptId, today: event.day });
    return keep(all);
  }

  function isPoison(error) {
    if (!error || typeof error.status !== "number" || error.status < 400 || error.status >= 500 || error.status === 429) return false;
    return error.code !== "reset_required" && error.code !== "invalid_generation" && error.code !== "stale_generation";
  }

  async function flushSkillOutbox(owner, epoch, generation, known) {
    let complete = true;
    keepWaiting("skills", known);
    for (const event of store.skillOutbox()) {
      if (!current(owner, epoch)) return false;
      try {
        const payload = await putJSON("/api/v2/attempt", event, owner, generation);
        if (!current(owner, epoch)) return false;
        const accepted = acceptGeneration(payload, owner);
        if (accepted.generation !== generation || accepted.replaced) return false;
        if (!payload.record || typeof payload.record !== "object" || Array.isArray(payload.record)) throw new Error("invalid-skill-response");
        saveSkillRecord(event.skillId, payload.record);
        known[event.skillId] = payload.record;
        store.removeSkillAttempt(event.attemptId);
        keepWaiting("skills", known);
      } catch (error) {
        handleGenerationConflict(error, owner);
        if (current(owner, epoch)) emit("iewt:sync-error", { area: "skills", error: error.code || error.message });
        complete = false;
        if (isPoison(error)) { store.removeSkillAttempt(event.attemptId); keepWaiting("skills", known); continue; }
        break;
      }
    }
    return complete && store.skillOutbox().length === 0;
  }

  function mergeStableProgress(remote, local) {
    const merged = {};
    for (const source of [remote, local]) {
      for (const [courseId, value] of Object.entries(source || {})) {
        const done = new Set((merged[courseId] && merged[courseId].done) || []);
        for (const stageId of Array.isArray(value && value.done) ? value.done : []) done.add(stageId);
        merged[courseId] = { done: [...done] };
      }
    }
    return store.setStableProgress(merged);
  }

  async function pullAcademyState(payload, owner, epoch, generation, sent = {}) {
    if (!payload || !Object.hasOwn(payload, "stableProgress")) return { stableComplete: false, skillComplete: false, preferencesComplete: false, projectsComplete: false };
    const ids = window.COURSE_STAGE_IDS || {}, carried = (courseId, stageId) => doneSet(sent[courseId]).has((ids[courseId] || []).indexOf(stageId));
    let stableComplete = false, skillComplete = false, preferencesComplete = false, projectsComplete = false;

    try {
      const own = store.preferences(), stored = typeof payload.preferencesStored === "boolean" ? payload.preferencesStored : accountScopeExisted;
      const settled = stored || Object.keys(own).every((name) => payload.preferences && payload.preferences[name] === own[name]);
      const saved = settled ? { preferences: payload.preferences, generation } : await putJSON("/api/v2/preferences", own, owner, generation);
      if (!current(owner, epoch)) return { stableComplete, skillComplete, preferencesComplete, projectsComplete };
      const accepted = acceptGeneration(saved, owner);
      if (accepted.generation !== generation || accepted.replaced || !saved.preferences) throw new Error("invalid-preferences-response");
      store.setPreferences(saved.preferences);
      preferencesComplete = true;
    } catch (error) {
      handleGenerationConflict(error, owner);
      if (current(owner, epoch)) emit("iewt:sync-error", { area: "preferences", error: error.code || error.message });
    }

    try {
      const remote = payload.stableProgress;
      if (!remote || typeof remote !== "object" || Array.isArray(remote)) throw new Error("invalid-stable-progress");
      const merged = mergeStableProgress(remote, store.stableProgress());
      for (const [courseId, value] of Object.entries(merged)) {
        const remoteDone = new Set(Array.isArray(remote[courseId] && remote[courseId].done) ? remote[courseId].done : []);
        for (const stageId of value.done) {
          if (remoteDone.has(stageId) || carried(courseId, stageId)) continue;
          const saved = await putJSON("/api/v2/progress", { courseId, stageId, complete: true }, owner, generation);
          if (!current(owner, epoch)) return { stableComplete, skillComplete, preferencesComplete, projectsComplete };
          const accepted = acceptGeneration(saved, owner);
          if (accepted.generation !== generation || accepted.replaced) return { stableComplete, skillComplete, preferencesComplete, projectsComplete };
        }
      }
      stableComplete = true;
    } catch (error) {
      handleGenerationConflict(error, owner);
      if (current(owner, epoch)) emit("iewt:sync-error", { area: "stable-progress", error: error.code || error.message });
    }

    try {
      if (!payload.skillMastery || typeof payload.skillMastery !== "object" || Array.isArray(payload.skillMastery)) throw new Error("invalid-skill-mastery");
      skillComplete = await flushSkillOutbox(owner, epoch, generation, { ...payload.skillMastery });
    } catch (error) {
      handleGenerationConflict(error, owner);
      if (current(owner, epoch)) emit("iewt:sync-error", { area: "skills", error: error.code || error.message });
    }

    try {
      if (!payload.projects || typeof payload.projects !== "object" || Array.isArray(payload.projects)) throw new Error("invalid-projects");
      const local = store.projects();
      const merged = { ...payload.projects };
      for (const [projectId, value] of Object.entries(local)) {
        const remote = payload.projects[projectId];
        merged[projectId] = {
          mode: value.mode || (remote && remote.mode) || "guided",
          done: [...new Set([...(remote && remote.done || []), ...(value.done || [])])],
        };
      }
      for (const [projectId, value] of Object.entries(merged)) {
        const remote = payload.projects[projectId];
        if (remote && remote.mode === value.mode && remote.done.length === value.done.length && value.done.every((taskId) => remote.done.includes(taskId))) continue;
        const saved = await putJSON("/api/v2/project", { projectId, mode: value.mode, completedTaskIds: value.done }, owner, generation);
        if (!current(owner, epoch)) return { stableComplete, skillComplete, preferencesComplete, projectsComplete };
        const accepted = acceptGeneration(saved, owner);
        if (accepted.generation !== generation || accepted.replaced || !saved.project) throw new Error("invalid-project-response");
        merged[projectId] = saved.project;
      }
      store.setProjects(merged);
      projectsComplete = true;
    } catch (error) {
      handleGenerationConflict(error, owner);
      if (current(owner, epoch)) emit("iewt:sync-error", { area: "projects", error: error.code || error.message });
    }

    return { stableComplete, skillComplete, preferencesComplete, projectsComplete };
  }

  async function flushMasteryOutbox(owner, epoch, generation, known) {
    let complete = true;
    keepWaiting("mastery", known);
    for (const event of store.masteryOutbox()) {
      if (!current(owner, epoch)) return false;
      try {
        const payload = await putJSON("/api/mastery", event, owner, generation);
        if (!current(owner, epoch)) return false;
        const accepted = acceptGeneration(payload, owner);
        if (accepted.generation !== generation || accepted.replaced) return false;
        if (!payload.record || typeof payload.record !== "object" || Array.isArray(payload.record)) {
          throw new Error("invalid-mastery-response");
        }
        saveMasteryRecord(event.itemId, payload.record);
        known[event.itemId] = payload.record;
        store.removeMasteryAttempt(event.attemptId);
        keepWaiting("mastery", known);
      } catch (error) {
        handleGenerationConflict(error, owner);
        if (current(owner, epoch)) emit("iewt:sync-error", { area: "mastery", error: error.code || error.message });
        complete = false;
        if (isPoison(error)) { store.removeMasteryAttempt(event.attemptId); keepWaiting("mastery", known); continue; }
        break;
      }
    }
    return complete && store.masteryOutbox().length === 0;
  }

  async function pullAll(epoch, owner, bootstrapPayload = null) {
    return enqueue(async () => {
      if (!current(owner, epoch)) return false;
      let progressComplete = false, statsComplete = false, masteryComplete = false, placementComplete = false;
      let progressUploaded = false;

      try {
        const payload = bootstrapPayload || await getJSON("/api/progress", {
          headers: ownerHeaders(owner, { Accept: "application/json" }),
        });
        if (!current(owner, epoch)) return false;
        const { generation } = acceptGeneration(payload, owner);
        const remote = payload.progress;
        if (!remote || typeof remote !== "object" || Array.isArray(remote)) throw new Error("invalid-progress");

        const local = store.progress();
        const combined = { ...remote };
        for (const [model, value] of Object.entries(local)) {
          const union = new Set([...doneSet(remote[model]), ...doneSet(value)]);
          combined[model] = { done: [...union].sort((a, b) => a - b) };
        }
        const merged = store.setProgress(combined);
        const pending = Object.entries(merged).filter(([model, value]) => {
          const remoteDone = doneSet(remote[model]);
          return value.done.some((index) => !remoteDone.has(index));
        });
        if (pending.length) {
          await Promise.all(pending.map(([model, value]) =>
            putJSON("/api/progress", { model, done: value.done }, owner, generation)));
          progressUploaded = true;
        }
        if (!current(owner, epoch)) return false;
        progressComplete = true;
      } catch (error) {
        handleGenerationConflict(error, owner);
        if (current(owner, epoch)) emit("iewt:sync-error", { area: "progress", error: error.code || error.message });
      }

      try {
        if (!current(owner, epoch)) return false;

        const payload = bootstrapPayload && !progressUploaded ? bootstrapPayload : await getJSON("/api/stats", {
          headers: ownerHeaders(owner, { Accept: "application/json" }),
        });
        if (!current(owner, epoch)) return false;
        const { generation, replaced } = acceptGeneration(payload, owner);
        if (replaced) progressComplete = false;
        const remote = payload.stats;
        if (!remote || typeof remote !== "object" || Array.isArray(remote)) throw new Error("invalid-stats");
        if (window.Gamify) {
          window.Gamify.merge(remote, { progressComplete });
          const local = window.Gamify.get();
          const remoteLast = store.normalizeDay(remote.last);
          const remoteStreak = Number.isSafeInteger(Number(remote.streak)) ? Number(remote.streak) : 0;

          if (local.last !== remoteLast || local.streak !== remoteStreak) {
            const saved = await putJSON("/api/stats", { streak: local.streak || 0, last: local.last || null }, owner, generation);
            if (!current(owner, epoch)) return false;
            if (saved.stats) window.Gamify.merge(saved.stats, { progressComplete });
          }
        }
        statsComplete = true;
      } catch (error) {
        handleGenerationConflict(error, owner);
        if (current(owner, epoch)) emit("iewt:sync-error", { area: "stats", error: error.code || error.message });
      }

      try {
        if (!current(owner, epoch)) return false;
        const payload = bootstrapPayload || await getJSON("/api/mastery", {
          headers: ownerHeaders(owner, { Accept: "application/json" }),
        });
        if (!current(owner, epoch)) return false;
        const { generation, replaced } = acceptGeneration(payload, owner);
        if (replaced) { progressComplete = false; statsComplete = false; }
        const remote = payload.mastery;
        if (!remote || typeof remote !== "object" || Array.isArray(remote)) throw new Error("invalid-mastery");
        masteryComplete = await flushMasteryOutbox(owner, epoch, generation, { ...remote });
      } catch (error) {
        handleGenerationConflict(error, owner);
        if (current(owner, epoch)) emit("iewt:sync-error", { area: "mastery", error: error.code || error.message });
      }

      try {
        if (!current(owner, epoch)) return false;
        const payload = bootstrapPayload || await getJSON("/api/placement", {
          headers: ownerHeaders(owner, { Accept: "application/json" }),
        });
        if (!current(owner, epoch)) return false;
        const { generation, replaced } = acceptGeneration(payload, owner);
        if (replaced) { progressComplete = false; statsComplete = false; masteryComplete = false; }
        const remote = placementValue(payload.placement);
        if (remote === undefined) throw new Error("invalid-placement");
        const local = store.placement();
        let selected = remote;
        if (local && (!remote || local.completedDay >= remote.completedDay)) {
          const saved = await putJSON("/api/placement", local, owner, generation);
          if (!current(owner, epoch)) return false;
          const accepted = acceptGeneration(saved, owner);
          if (accepted.generation !== generation || accepted.replaced) return false;
          selected = placementValue(saved.placement);
          if (selected === undefined || selected == null) throw new Error("invalid-placement-response");
        }
        store.setPlacement(selected);
        placementComplete = true;
      } catch (error) {
        handleGenerationConflict(error, owner);
        if (current(owner, epoch)) emit("iewt:sync-error", { area: "placement", error: error.code || error.message });
      }

      if (!current(owner, epoch)) return false;
      const academy = await pullAcademyState(bootstrapPayload, owner, epoch, store.syncGeneration(owner), progressComplete ? store.progress() : {});
      if (!current(owner, epoch)) return false;
      emit("iewt:synced", { owner, progressComplete, statsComplete, masteryComplete, placementComplete, ...academy });
      return progressComplete && statsComplete && masteryComplete && placementComplete &&
        Object.values(academy).every(Boolean);
    });
  }

  function safeResetError(error) {
    const wrapped = new Error("Your account progress could not be reset. Nothing was removed from this device.");
    wrapped.code = error && error.code ? error.code : "reset_failed";
    wrapped.status = error && error.status;
    return wrapped;
  }

  async function resetProgress() {
    await ready;
    if (resetPromise) return resetPromise;

    const signedIn = !!user;
    const owner = user && user.id;
    const epoch = ++mutationEpoch;
    resetting = true;
    setStatus("resetting");
    emit("iewt:reset-state", { state: "starting", signedIn });

    const operation = enqueue(async () => {

      if (signedIn) {
        if (!backend || !current(owner, epoch, true)) throw new Error("account-changed");
        const payload = await deleteProgress(owner);
        const generation = payloadGeneration(payload);
        const active = capturedOwnerActive(owner);
        const cleared = store.resetLearning(owner, { generation, announce: active });
        if (active && window.Gamify && typeof window.Gamify.reset === "function") {
          window.Gamify.reset({ storageAlreadyCleared: true });
        }
        const result = { ok: true, signedIn, owner, generation, active, cleared };
        if (active) {
          emit("iewt:progress-reset", result);
          emit("iewt:synced", { owner, progressComplete: true, statsComplete: true, masteryComplete: true, placementComplete: true, reset: true, generation });
          setStatus("ready");
        } else if (authStatus === "resetting") {
          setStatus("account-changed");
        }
        emit("iewt:reset-state", { state: "success", signedIn, owner, active, generation });
        return result;
      }

      const generation = store.syncGeneration(null);
      const active = capturedOwnerActive(null);
      const cleared = store.resetLearning(null, { generation, announce: active });
      if (active && window.Gamify && typeof window.Gamify.reset === "function") {
        window.Gamify.reset({ storageAlreadyCleared: true });
      }
      const result = { ok: true, signedIn, owner: null, generation, active, cleared };
      if (active) {
        emit("iewt:progress-reset", result);
        emit("iewt:synced", { owner: null, progressComplete: true, statsComplete: true, masteryComplete: true, placementComplete: true, reset: true, generation });
        setStatus(backend ? "ready" : "offline");
      } else if (authStatus === "resetting") {
        setStatus("account-changed");
      }
      emit("iewt:reset-state", { state: "success", signedIn, owner: null, active, generation });
      return result;
    });

    resetPromise = operation.catch((error) => {
      const safe = safeResetError(error);
      if (capturedOwnerActive(owner)) setStatus("error", safe.message);
      else if (authStatus === "resetting") setStatus("account-changed");
      emit("iewt:reset-state", { state: "error", signedIn, error: safe.message, code: safe.code });
      throw safe;
    }).finally(() => {
      resetting = false;
      resetPromise = null;
    });
    return resetPromise;
  }

  async function recordMasteryAttempt(itemId, options = {}) {
    if (authStatus === "checking" || authStatus === "syncing") await ready;
    if (resetting) throw new Error("Learning data is being reset. Try again in a moment.");
    if (!validMasteryItem(itemId) || typeof options.correct !== "boolean" || typeof options.hinted !== "boolean") {
      throw new TypeError("Invalid mastery attempt");
    }
    const day = store.normalizeDay(options.day || localDay());
    const attemptId = options.attemptId || newAttemptId();
    if (!day || !validAttemptId(attemptId)) throw new TypeError("Invalid mastery attempt");
    const scheduler = window.MasteryScheduler;
    if (!scheduler || typeof scheduler.apply !== "function") throw new Error("Review engine is unavailable.");

    const event = { itemId, correct: options.correct, hinted: options.hinted, attemptId, day };
    const previous = store.mastery()[itemId] || null;
    const localRecord = saveMasteryRecord(itemId, scheduler.apply(previous, {
      correct: event.correct,
      hinted: event.hinted,
      attemptId: event.attemptId,
      today: event.day,
    }));
    store.queueMasteryAttempt(event);
    emit("iewt:mastery-state", { itemId, record: localRecord, synced: false });

    if (!backend || !user) return { record: localRecord, synced: false };
    const owner = user.id, epoch = mutationEpoch;
    return enqueue(async () => {
      if (!current(owner, epoch)) return { record: localRecord, synced: false };
      const generation = store.syncGeneration(owner);
      try {
        const payload = await putJSON("/api/mastery", event, owner, generation);
        if (!current(owner, epoch)) return { record: localRecord, synced: false };
        const accepted = acceptGeneration(payload, owner);
        if (accepted.generation !== generation || accepted.replaced) return { record: localRecord, synced: false };
        if (!payload.record || typeof payload.record !== "object" || Array.isArray(payload.record)) {
          throw new Error("invalid-mastery-response");
        }
        const record = saveMasteryRecord(itemId, payload.record);
        store.removeMasteryAttempt(attemptId);
        emit("iewt:mastery-state", { itemId, record, synced: true, duplicate: !!payload.duplicate });
        return { record, synced: true, duplicate: !!payload.duplicate };
      } catch (error) {
        handleGenerationConflict(error, owner);
        if (current(owner, epoch)) emit("iewt:sync-error", { area: "mastery", error: error.code || error.message });
        return { record: localRecord, synced: false };
      }
    });
  }

  async function recordSkillAttempt(skillId, itemId, options = {}) {
    if (authStatus === "checking" || authStatus === "syncing") await ready;
    if (resetting) throw new Error("Learning data is being reset. Try again in a moment.");
    if (!validMasteryItem(skillId) || !validMasteryItem(itemId) || typeof options.correct !== "boolean" || typeof options.hinted !== "boolean") {
      throw new TypeError("Invalid skill attempt");
    }
    const day = store.normalizeDay(options.day || localDay());
    const attemptId = options.attemptId || newAttemptId();
    if (!day || !validAttemptId(attemptId)) throw new TypeError("Invalid skill attempt");
    const scheduler = window.SkillMasteryScheduler;
    if (!scheduler || typeof scheduler.apply !== "function") throw new Error("Skill mastery engine is unavailable.");
    const event = { skillId, itemId, correct: options.correct, hinted: options.hinted, attemptId, day };
    const previous = store.skillMastery()[skillId] || null;
    const localRecord = saveSkillRecord(skillId, scheduler.apply(previous, {
      correct: event.correct,
      hinted: event.hinted,
      attemptId: event.attemptId,
      today: event.day,
    }));
    store.queueSkillAttempt(event);
    emit("iewt:skill-state", { skillId, record: localRecord, synced: false });
    if (!backend || !user) return { record: localRecord, synced: false };

    const owner = user.id, epoch = mutationEpoch;
    return enqueue(async () => {
      if (!current(owner, epoch)) return { record: localRecord, synced: false };
      const generation = store.syncGeneration(owner);
      try {
        const payload = await putJSON("/api/v2/attempt", event, owner, generation);
        if (!current(owner, epoch)) return { record: localRecord, synced: false };
        const accepted = acceptGeneration(payload, owner);
        if (accepted.generation !== generation || accepted.replaced) return { record: localRecord, synced: false };
        const record = saveSkillRecord(skillId, payload.record);
        store.removeSkillAttempt(attemptId);
        emit("iewt:skill-state", { skillId, record, synced: true, duplicate: !!payload.duplicate });
        return { record, synced: true, duplicate: !!payload.duplicate };
      } catch (error) {
        handleGenerationConflict(error, owner);
        if (current(owner, epoch)) emit("iewt:sync-error", { area: "skills", error: error.code || error.message });
        return { record: localRecord, synced: false };
      }
    });
  }

  async function savePreferences(value) {
    if (authStatus === "checking" || authStatus === "syncing") await ready;
    if (resetting) throw new Error("Learning data is being reset. Try again in a moment.");
    const local = store.setPreferences(value);
    emit("iewt:preferences-state", { preferences: local, synced: false });
    if (!backend || !user) return { preferences: local, synced: false };
    const owner = user.id, epoch = mutationEpoch;
    return enqueue(async () => {
      if (!current(owner, epoch)) return { preferences: local, synced: false };
      const generation = store.syncGeneration(owner);
      try {
        const payload = await putJSON("/api/v2/preferences", local, owner, generation);
        if (!current(owner, epoch)) return { preferences: local, synced: false };
        const accepted = acceptGeneration(payload, owner);
        if (accepted.generation !== generation || accepted.replaced || !payload.preferences) return { preferences: local, synced: false };
        const saved = store.setPreferences(payload.preferences);
        emit("iewt:preferences-state", { preferences: saved, synced: true });
        return { preferences: saved, synced: true };
      } catch (error) {
        handleGenerationConflict(error, owner);
        if (current(owner, epoch)) emit("iewt:sync-error", { area: "preferences", error: error.code || error.message });
        return { preferences: local, synced: false };
      }
    });
  }

  async function saveProject(projectId, mode, completedTaskIds) {
    if (authStatus === "checking" || authStatus === "syncing") await ready;
    if (resetting) throw new Error("Learning data is being reset. Try again in a moment.");
    const projects = store.projects();
    projects[projectId] = { mode, done: completedTaskIds };
    const local = store.setProjects(projects);
    if (!local[projectId]) throw new TypeError("Invalid project progress");
    emit("iewt:project-state", { projectId, project: local[projectId], synced: false });
    if (!backend || !user) return { project: local[projectId], synced: false };
    const owner = user.id, epoch = mutationEpoch;
    return enqueue(async () => {
      if (!current(owner, epoch)) return { project: local[projectId], synced: false };
      const generation = store.syncGeneration(owner);
      try {
        const payload = await putJSON("/api/v2/project", { projectId, mode: local[projectId].mode, completedTaskIds: local[projectId].done }, owner, generation);
        if (!current(owner, epoch)) return { project: local[projectId], synced: false };
        const accepted = acceptGeneration(payload, owner);
        if (accepted.generation !== generation || accepted.replaced || !payload.project) return { project: local[projectId], synced: false };
        local[projectId] = payload.project;
        store.setProjects(local);
        emit("iewt:project-state", { projectId, project: payload.project, synced: true });
        return { project: payload.project, synced: true };
      } catch (error) {
        handleGenerationConflict(error, owner);
        if (current(owner, epoch)) emit("iewt:sync-error", { area: "projects", error: error.code || error.message });
        return { project: local[projectId], synced: false };
      }
    });
  }

  async function savePlacement(value) {
    if (authStatus === "checking" || authStatus === "syncing") await ready;
    if (resetting) throw new Error("Learning data is being reset. Try again in a moment.");
    const placement = placementValue(value);
    if (!placement) throw new TypeError("Invalid placement result");
    const local = store.setPlacement(placement);
    emit("iewt:placement-state", { placement: local, synced: false });
    if (!backend || !user) return { placement: local, synced: false };

    const owner = user.id, epoch = mutationEpoch;
    return enqueue(async () => {
      if (!current(owner, epoch)) return { placement: local, synced: false };
      const generation = store.syncGeneration(owner);
      try {
        const payload = await putJSON("/api/placement", local, owner, generation);
        if (!current(owner, epoch)) return { placement: local, synced: false };
        const accepted = acceptGeneration(payload, owner);
        if (accepted.generation !== generation || accepted.replaced) return { placement: local, synced: false };
        const saved = placementValue(payload.placement);
        if (!saved) throw new Error("invalid-placement-response");
        store.setPlacement(saved);
        emit("iewt:placement-state", { placement: saved, synced: true });
        return { placement: saved, synced: true };
      } catch (error) {
        const reset = handleGenerationConflict(error, owner);
        if (current(owner, epoch)) emit("iewt:sync-error", { area: "placement", error: error.code || error.message });
        if (reset) return { placement: null, synced: false, saved: false, reset: true };
        return { placement: local, synced: false, saved: true };
      }
    });
  }

  async function clearPlacement() {
    if (authStatus === "checking" || authStatus === "syncing") await ready;
    if (resetting) throw new Error("Learning data is being reset. Try again in a moment.");
    if (!backend || !user) {
      store.setPlacement(null);
      emit("iewt:placement-state", { placement: null, synced: false, cleared: true });
      return { placement: null, synced: false };
    }

    const owner = user.id, epoch = mutationEpoch;
    return enqueue(async () => {
      if (!current(owner, epoch)) throw new Error("account-changed");
      const generation = store.syncGeneration(owner);
      try {
        const payload = await deletePlacement(owner, generation);
        if (!current(owner, epoch)) throw new Error("account-changed");
        const accepted = acceptGeneration(payload, owner);
        if (accepted.generation !== generation || accepted.replaced) throw new Error("reset-required");
        store.setPlacement(null);
        emit("iewt:placement-state", { placement: null, synced: true, cleared: true });
        return { placement: null, synced: true };
      } catch (error) {
        const reset = handleGenerationConflict(error, owner);
        if (reset) {
          emit("iewt:placement-state", { placement: null, synced: true, cleared: true, reset: true });
          return { placement: null, synced: true, reset: true };
        }
        if (current(owner, epoch)) emit("iewt:sync-error", { area: "placement", error: error.code || error.message });
        throw error;
      }
    });
  }

  const Auth = {
    user() { return user; },
    isSignedIn() { return !!user; },
    hasBackend() { return backend; },
    status() { return authStatus; },
    error() { return lastError; },
    isResetting() { return resetting; },
    whenReady() { return ready; },
    signIn() {
      if (backend) location.href = "/auth/google";
      else window.toast("Google sign-in is unavailable right now. Progress is still saved on this device.");
    },
    async signOut() {
      if (!backend || !user || resetting) return false;
      const owner = user.id;
      const epoch = ++mutationEpoch;
      setStatus("signing-out");
      try {
        await getJSON("/auth/logout", {
          method: "POST",
          headers: ownerHeaders(owner, { Accept: "application/json" }),
        });
        if (!user || user.id !== owner || epoch !== mutationEpoch) return false;
        user = null;
        store.bindOwner(null, { claimAnonymous: false, announce: true });
        setStatus("ready");
        location.href = "/lab/";
        return true;
      } catch (error) {
        if (user && user.id === owner && epoch === mutationEpoch) {
          setStatus("error", "Sign out could not be completed.");
          window.toast("Sign out could not be completed. Your account and saved progress are unchanged.");
        }
        return false;
      }
    },
    async pushProgress(model, done) {

      const waitedForOwner = authStatus === "checking" || authStatus === "syncing";
      if (waitedForOwner && !resetting) await ready;
      if (!backend || !user || resetting) return false;
      const owner = user.id, epoch = mutationEpoch;
      let transferable = done;
      if (waitedForOwner && accountScopeExisted) {
        const baseline = doneSet(bootAnonymousProgress[model]);
        transferable = Array.isArray(done) ? done.filter((index) => !baseline.has(index)) : done;
      }
      const completed = mergeLocalProgress(model, transferable);
      if (!completed) return false;
      if (waitedForOwner && accountScopeExisted) store.removeAnonymousProgress(model, transferable);
      emit("iewt:synced", { owner, progressComplete: false, statsComplete: false, local: true });
      return enqueue(async () => {
        if (!current(owner, epoch)) return false;
        const generation = store.syncGeneration(owner);
        try {
          await putJSON("/api/progress", { model, done: completed }, owner, generation);
          return current(owner, epoch);
        } catch (error) {
          handleGenerationConflict(error, owner);
          if (current(owner, epoch)) emit("iewt:sync-error", { area: "progress", error: error.code || error.message });
          return false;
        }
      });
    },
    async pushStableProgress(courseId, stageId) {
      const waitedForOwner = authStatus === "checking" || authStatus === "syncing";
      if (waitedForOwner && !resetting) await ready;
      if (resetting || typeof courseId !== "string" || typeof stageId !== "string") return false;
      const progress = store.stableProgress();
      const done = new Set(Array.isArray(progress[courseId] && progress[courseId].done) ? progress[courseId].done : []);
      done.add(stageId);
      progress[courseId] = { done: [...done] };
      const saved = store.setStableProgress(progress);
      if (!saved[courseId] || !saved[courseId].done.includes(stageId)) return false;
      if (!backend || !user) return true;
      const owner = user.id, epoch = mutationEpoch;
      if (waitedForOwner && accountScopeExisted) {
        const baseline = new Set((bootAnonymousStableProgress[courseId] && bootAnonymousStableProgress[courseId].done) || []);
        if (!baseline.has(stageId)) store.removeAnonymousStableProgress(courseId, [stageId]);
      }
      return enqueue(async () => {
        if (!current(owner, epoch)) return false;
        const generation = store.syncGeneration(owner);
        try {
          await putJSON("/api/v2/progress", { courseId, stageId, complete: true }, owner, generation);
          return current(owner, epoch);
        } catch (error) {
          handleGenerationConflict(error, owner);
          if (current(owner, epoch)) emit("iewt:sync-error", { area: "stable-progress", error: error.code || error.message });
          return false;
        }
      });
    },
    async pushStats(stats) {
      const waitedForOwner = authStatus === "checking" || authStatus === "syncing";
      if (waitedForOwner && !resetting) await ready;
      if (!backend || !user || resetting) return false;
      const owner = user.id, epoch = mutationEpoch;
      const local = mergeLocalActivity(stats);
      if (waitedForOwner && accountScopeExisted) store.setAnonymousGamify(bootAnonymousGamify);
      const snapshot = { streak: local.streak || 0, last: local.last || null };
      return enqueue(async () => {
        if (!current(owner, epoch)) return false;
        const generation = store.syncGeneration(owner);
        try {
          const saved = await putJSON("/api/stats", snapshot, owner, generation);
          if (!current(owner, epoch)) return false;
          if (saved.stats && window.Gamify) window.Gamify.merge(saved.stats);
          return true;
        } catch (error) {
          handleGenerationConflict(error, owner);
          if (current(owner, epoch)) emit("iewt:sync-error", { area: "stats", error: error.code || error.message });
          return false;
        }
      });
    },
    recordMasteryAttempt,
    recordSkillAttempt,
    savePreferences,
    saveProject,
    savePlacement,
    clearPlacement,
    resetProgress,
    resetLearningData: resetProgress,
  };

  async function initialPayload() {
    try {
      return {
        payload: await getJSON("/api/v2/bootstrap", { headers: { Accept: "application/json" } }),
        bootstrap: true,
        academy: true,
      };
    } catch (error) {

      if (!error || (error.status !== 404 && error.status !== 405)) throw error;
      try {
        return {
          payload: await getJSON("/api/bootstrap", { headers: { Accept: "application/json" } }),
          bootstrap: true,
          academy: false,
        };
      } catch (legacyError) {
        if (!legacyError || (legacyError.status !== 404 && legacyError.status !== 405)) throw legacyError;
        return {
          payload: await getJSON("/api/me", { headers: { Accept: "application/json" } }),
          bootstrap: false,
          academy: false,
        };
      }
    }
  }

  async function init() {
    setStatus("checking");
    try {
      const initial = await initialPayload();
      const payload = initial.payload;
      backend = true;
      if (!payload || typeof payload !== "object" || Array.isArray(payload) || !("user" in payload)) {
        throw new Error("invalid-user-response");
      }
      if (payload.user != null && (!payload.user || typeof payload.user.id !== "string" || !payload.user.id.trim())) {
        throw new Error("invalid-user");
      }
      user = payload.user ? { ...payload.user, id: payload.user.id.trim() } : null;
      accountScopeExisted = !!user && store.hasOwnerState(user.id);
      store.bindOwner(user && user.id, { claimAnonymous: true, announce: true });
      if (user) {
        setStatus("syncing");
        await pullAll(mutationEpoch, user.id, initial.bootstrap ? payload : null);
      }
      if (authStatus !== "account-changed") setStatus("ready");
    } catch (error) {
      backend = false;
      user = null;

      store.bindOwner(null, { claimAnonymous: false, announce: false });
      setStatus("offline", error && error.message ? error.message : "offline");
    } finally {
      resolveReady();
      emit("iewt:auth-ready", { status: authStatus, user });
    }
  }

  document.addEventListener("iewt:owner-external", (event) => {
    const observed = event.detail && event.detail.owner;
    if (!user || observed === user.id) return;

    mutationEpoch++;
    user = null;
    store.bindOwner(null, { claimAnonymous: false, announce: false });
    setStatus("account-changed");
    emit("iewt:auth-ready", { status: authStatus, user: null });
    emit("iewt:synced", { owner: null, progressComplete: false, statsComplete: false, masteryComplete: false, placementComplete: false });
  });

  window.Auth = Object.freeze(Auth);
  void init();
})();
