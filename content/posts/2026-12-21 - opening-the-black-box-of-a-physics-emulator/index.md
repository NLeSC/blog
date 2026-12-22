---
layout: post
title: "Opening the black box of a physics emulator"
subtitle: "What a neural network learns about chemical patterns, and what happens when we turn its internal knobs"
cover: "./gray-scott-cover.png"
author: eScience Editorial Team
published: false
tags:
  - Machine Learning
  - Deep Learning
  - Neural Networks
  - Physics
---

*By* [*Simone Ciarella*](https://orcid.org/0000-0002-9247-139X) and [*Federica Riti*](https://orcid.org/0000-0002-1466-9077)

*This is a story about looking inside a neural network that has learned to imitate a chemical pattern. We never gave it the equations, and we never asked what it was thinking. Instead, we trained a second network to turn its internal state into a set of candidate "features", and then we poked those features to see which ones matter.*

## Why we need to look inside a neural network

Neural networks are very good at finding patterns, but they do not follow explicit rules. A high accuracy score does not tell us how a prediction was made. A network can score well by using a coincidence in the training data, a problem known as shortcut learning or the "Clever Hans" effect, and its error metrics will not warn us. In science there is another reason to look inside: if a network has learned a useful description of a physical system, that description might teach us something, if we can read it.

We trained an emulator of the **Gray-Scott model** and used a **sparse autoencoder (SAE)** to pull a set of features out of its internal activations. We then tested those features in three ways: we watched how they relate to physical quantities, we broke a prediction into feature contributions, and we changed features inside the running network to see what happened. A fuller and more technical account is available in [our paper](https://arxiv.org/pdf/2612.34948).

## The Gray-Scott model: chemical spots in motion

The Gray-Scott model describes two chemicals, $U$ and $V$, reacting and diffusing on a $64 \times 64$ grid with wrap-around edges:

$$
\frac{\partial u}{\partial t} = D_u \nabla^2 u - u v^2 + F(1-u),
\qquad
\frac{\partial v}{\partial t} = D_v \nabla^2 v + u v^2 - (F+k)v .
$$

The term $uv^2$ is autocatalytic: two copies of $V$ make more $V$. The feed $F$ adds $U$, the drain $(F+k)$ removes $V$, and diffusion spreads both chemicals. With the values used here, the system forms round spots about 10 cells apart. The number of spots moves between about 20 and 40, and the pattern never sits still: spots move, split, merge and disappear. Since we know the equations exactly, we can compare what the network represents with quantities from the simulation.

<figure>
<img src="./gray-scott-pattern.gif" alt="Animation of the Gray-Scott system: bright spots on a dark grid move, split, merge and disappear." />
<figcaption>The Gray-Scott system on its own. Spots move, split, merge and disappear, and the pattern never sits still.</figcaption>
</figure>

## The emulator: predicting 100 steps ahead

The network we want to understand is an *emulator*. It sees two snapshots of the fields $(u, v)$ taken 100 simulation steps apart, and predicts the state 100 steps after the second one. One call replaces 100 steps of the simulation.

The emulator is a convolutional neural network. Each cell gets a **token** of 32 numbers, built from its own $u$ and $v$ values at the two input times. Convolutional layers mix information from nearby cells, and an output layer predicts how $u$ and $v$ change over the next 100 steps. The grid has $64 \times 64$ cells, so each input gives 4096 tokens. These are the tokens that the SAE will later read.

<figure>
<img src="./emulator-rollout.gif" alt="Side-by-side animation of the true Gray-Scott simulation and the emulator's one-call prediction as the input window moves forward in time." />
<figcaption>Left: the true simulation. Right: the emulator's one-call prediction. Each frame uses two true snapshots taken 100 steps apart, and the input window moves forward by 25 steps per frame.</figcaption>
</figure>

On one call, the error is small, far below what we get by simply repeating the input. When the emulator runs on its own for ten calls, individual spots end up in different positions than in the true simulation, but the pattern as a whole survives, with almost the same number of spots and the same fraction of the grid covered by them.

## Sparse autoencoders: finding candidate features

It is tempting to think that each neuron means one thing. In practice a neuron often responds to several different things. A network can store more features than it has neurons by spreading them across overlapping directions, a phenomenon called **superposition**. This makes individual neurons hard to read.

A sparse autoencoder is a second network trained to rebuild the activations of one layer. It reads the 32-number token $\mathbf{h}$ of a cell, turns it into 512 scores, and keeps only the 16 largest. The rest are set to zero. It then rebuilds the token from those 16 active directions. Each direction and its activation is a candidate **feature**. The autoencoder is trained only to rebuild the token. It never sees the grid position, the equations or the future state.

<figure>
<img src="./sparse-autoencoder-schematic.png" alt="Clean schematic of a sparse autoencoder: a 32-number token is encoded into 512 candidate features, only 16 are active, and the decoder rebuilds the token." />
<figcaption>The sparse autoencoder reads the 32-number token of one cell, keeps only 16 of its 512 learned feature activations, and rebuilds the token from them. It never sees the equations or the next state.</figcaption>
</figure>

It rebuilds tokens it did not see during training almost perfectly, so 16 features capture most of the information. The SAE deliberately has far more features than the token has numbers. Through superposition, the emulator squeezes many features into a token of just 32 values, and the 512 slots of the SAE give it room to separate them again. A few features are active almost everywhere, while most are rare.

## What individual features respond to

We first asked which physical quantities can be read from the features. To do this, we fit a **linear probe**: a simple linear regression that predicts a quantity from the 512 feature activations of one cell. The probe recovers the local fields $u$ and $v$ and the reaction term $uv^2$ almost perfectly, and it also predicts the next change of $v$ well. Spatial derivatives are harder to read and are spread over several features. The average of $v$ over the whole grid cannot be recovered at all, which is expected: a token only sees a 22-cell neighbourhood in a 64-cell grid. 

<figure>
<img src="./feature-probes.png" alt="Bar chart comparing how well selected physical quantities can be predicted from all 512 features and from the best single feature." />
<figcaption>How well a simple linear probe can predict a quantity from the features. Local fields and the reaction term are easy to read; spatial derivatives are spread across features, and the grid-wide mean cannot be read at all.</figcaption>
</figure>

To see what individual features respond to, we can plot how strongly a feature is active in each cell of the grid and compare it with the physical quantity it follows. Feature 117 follows $v$: its bright regions match the spots. Feature 402 lights up on the right-hand edge of each spot, where $v$ falls from left to right. Because feature activations cannot be negative, 402 only sees one side of that change: in the gradient map it matches the blue edges and ignores the red ones.

<figure>
<img src="./feature-maps.png" alt="Four maps: the field v, feature 117 activation, the horizontal gradient of v, and feature 402 activation, which lights up only on the right-hand edge of each spot." />
<figcaption>Top: the field v and feature 117. Bottom: the horizontal gradient of v and feature 402. Feature 117 tracks the spots closely. Feature 402 lights up only on the blue right-hand edges, where v falls from left to right.</figcaption>
</figure>

We also studied how the features behave during division, the most common event in this regime of the Gray-Scott model. In a division, a spot stretches and splits into two. Just before the split, the dividing spot has two bright peaks joined by a narrow neck. The lowest point between the peaks is the **waist**. To find the features linked to division, we compared all 512 features in dividing spots and in similar spots that do not split, which we call control spots. The most interesting one seems to be feature 213, which is very active just before the split and especially at the waist. This tells us that feature 213 is connected to division, but not yet whether it causes the split or only reflects it.

<figure>
<img src="./division-example.png" alt="Five snapshots of a spot stretching and dividing into two spots." />
<figcaption>A spot stretches and divides into two, shown from left to right. The narrow neck between the two bright lobes is the region called the waist.</figcaption>
</figure>

## Attribution: splitting a prediction into feature contributions

**Feature attribution** asks how much each feature contributes to one prediction. Here we can do this exactly. The final part of the network acts on each cell separately and is linear, so the predicted change in $v$ splits into one contribution per active feature, plus a small error and a constant. Only the 16 active features matter. Each feature always pushes $v$ in the same direction: some features add $v$, others remove it. What changes from cell to cell is how strongly the feature is active.

At the waist of a dividing spot, two features account for most of the predicted drop in $v$. One is feature 117, which we have already seen following the spots. The other is feature 429. Compared with a control centre, feature 429 adds less $v$ at the waist and feature 117 removes more. As a result, the waist loses $v$ faster, which helps it thin out until the spot splits. Many other features add smaller contributions. Attribution tells us how features combine at one place and one moment. It does not tell us what the emulator would do without a feature. To test that, we need to step in.

<figure>
<img src="./attribution-at-waist.png" alt="Grouped bar chart of contributions from features 429, 117 and other features to the predicted change of v at the waist of a dividing spot and at a control spot centre." />
<figcaption>Contributions to the predicted change of v at the waist of a dividing spot and at a control spot centre. Feature 429 adds v and feature 117 removes v; together they make the waist lose v faster.</figcaption>
</figure>

## Steering: testing what each feature does

**Steering** means changing the network's internal activations while it runs. At each step, we take a chosen feature in each cell and either remove it, strengthen it, or reverse it. The other features stay the same. The edit is applied to every cell, but only matters where the feature is active. We use the same 32 starting states and run for 10 calls, once unchanged and once steered. The [paper](https://arxiv.org/pdf/2612.34948) tests several settings and gives the full steering protocol; here we show a few clear examples.

We start with feature **402**, which we saw earlier lighting up on the right-hand edge of each spot. If the emulator uses it, strengthening it should push spots right and reversing it should push them left. That is what happens: reversed, the spots drift left; strengthened, they drift right. 

<figure>
<img src="./steering-feature-402.gif" alt="Animation of steering feature 402: three panels show spots pushed left, unchanged, and pushed right, with white outlines marking the unchanged spots." />
<figcaption>Steering feature 402. Left: reversed, spots drift left. Centre: unchanged. Right: strengthened, spots drift right. In this example, after 10 calls the pattern has moved about 4 cells left in the reversed run and 2 cells right in the strengthened run. The white outlines mark the spots of the unchanged run.</figcaption>
</figure>

Next is feature **213**, which we found earlier to be very active at the waist just before a split. If feature 213 drove division, removing it should stop spots from splitting. Instead, almost nothing changes. Spots split at the same places and at the same times, and the numbers of splits, merges and spots stay close to the unchanged run. So feature 213 marks division without causing it, or other features take over its role when it is gone.

To look for features that do drive division, we went back to attribution. Besides features 429 and 117, which change the whole pattern when removed and are therefore not good candidates, the waist also receives small pushes from many other features, the ones grouped as other features in the attribution plot. From these we picked the seven that consistently push the waist toward splitting, and call them the **splitting group**. Steered together, the splitting group has a strong effect on division. Removing the group reduces splits by a third, reversing it suppresses almost all of them, and doubling it increases them by about half.

<figure>
<img src="./steering-splitting-group-panels.gif" alt="Three-panel animation of steering the splitting group, with the group removed on the left, the unchanged run in the centre, and the group reversed on the right; white outlines mark the unchanged spots." />
<figcaption>Steering the splitting group. Left: the group is removed. Centre: unchanged. Right: the group is reversed. In this example the spots split 4 times in 10 calls when unchanged, 2 times with the group removed, and once with the group reversed. The white outlines mark the spots of the unchanged run.</figcaption>
</figure>

> A feature can mark an event without causing it. And a feature that matters little in one place and one moment can still control the dynamics.

## Can we push the emulator to form sticks?

We trained a second emulator on two kinds of pattern: the **blob regime**, with compact spots, and the **stick regime**, with long, straight **sticks**. The network also receives a label telling it the regime, and a second SAE was trained on tokens from both.

Inside the stick regime, feature 159 separates sticks from blobs almost perfectly. It does not act as a stick detector when applied to the blob regime, but we can still use it there as a control knob. We took blob-regime states and switched feature 159 on at three random places, keeping it on while the emulator ran for 20 calls. A control run followed the same path with the feature off. We call this the push, and we repeated it for 120 states.

Keeping feature 159 on favours stick formation near the chosen places. After 20 calls, about 15% of nearby cells belong to elongated components with the push, against 3% without it. The effect appears after a few calls and stays local: over the whole grid, the fraction of cells covered by spots changes only slightly. A direct stick-shaped change to the field $v$ at the same places also creates sticks, but more slowly and with smaller pieces. The feature push is therefore not the only route to sticks; its advantage is speed and coherence. This test is inside the emulator only, not in the underlying equations.

<figure>
<img src="./stick-formation.gif" alt="Animation of the emulator in the blob regime, comparing a run without the push and a run with feature 159 held on at three marked sites over 20 calls." />
<figcaption>Holding feature 159 on in the blob regime. Left: without the push. Right: with the push at the three marked sites. In this example, the share of cells near a site in elongated components reaches 39% with the push and stays at 0% without it.</figcaption>
</figure>

## What we learned about interpretability

We started with a network that could predict chemical spots very well, but could not tell us how. Interpretability is a series of tests, not a single explanation. An SAE proposes candidate features, observation connects them to the physics, attribution explains one prediction, and steering checks whether the emulator really uses them. Trying another regime then checks whether the interpretation is general.

Our study also shows the limits. A feature can mark an event without causing it, a feature with only a small push can still control the dynamics, and a feature that works in one regime can fail in another while still acting as a control knob there.

For scientific emulators, this gives a clearer view of how the network predicts and a way to spot when a learned feature depends on one training regime. More than that, it turns a neural network into something we can question, test and learn from. Applying the same steps to other systems is a natural next step.

*This post is based on [our paper](https://arxiv.org/pdf/2612.34948), "Mechanistic interpretability of a Gray-Scott emulator with sparse autoencoders", by [Simone Ciarella](https://orcid.org/0000-0002-9247-139X) and [Federica Riti](https://orcid.org/0000-0002-1466-9077). The code is openly available at [github.com/NLeSC-Knowledge-Development/SAE-GrayScott](https://github.com/NLeSC-Knowledge-Development/SAE-GrayScott).*

*This post is part of the [MIME project](https://research-software-directory.org/projects/mime).*

*The authors used the assistance of AI for writing this blog.*
