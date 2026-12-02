---
layout: post
title: "How to read an AI weather forecast benchmark"
subtitle: "What Aardvark Weather’s grid and station tests actually measured"
author: Marcello Pichini
tags:
  - Climate
  - Machine Learning
  - Open Science
published: false
---

In the contiguous United States, Aardvark Weather had lower errors for station wind speed than the National Weather Service’s forecast product in the study, and higher errors than a station-corrected forecast from the European Centre for Medium-Range Weather Forecasts. The same model can look stronger or weaker depending on which line you follow across the chart. That makes Aardvark a useful case for anyone writing down what a benchmark established. [Aardvark Weather paper, Figure 5](https://doi.org/10.1038/s41586-025-08897-0)

I maintain AI Science Tracker, where I link reported results to their original studies and record how they were tested. For Aardvark, a reader needs to keep three things in view at once. What goes into the model? What counts as the reference? At what scale is the error measured? [AI Science Tracker record](https://aisciencetracker.org/share/2025-04-aardvark.html)

## Follow the observations into the model

A conventional forecast first estimates the current state of the atmosphere from observations and a prior forecast. A numerical model then advances that state in time. Aardvark learns a version of the whole chain. Its encoder takes observations from satellites, weather stations, ships and radiosondes and estimates the state of the atmosphere on a grid. A forecasting module advances that estimate. A decoder turns the gridded predictions into temperature and wind forecasts at station locations. [Aardvark Weather paper, Figure 1](https://doi.org/10.1038/s41586-025-08897-0)

Aardvark can start a forecast from observations without a conventional model’s forecast or analysis as input. During development, the team used ERA5 reanalysis to train the system. ERA5 combines historical observations with a numerical model to reconstruct past weather. The distinction matters if you are trying to reproduce the work. You would need the historical reconstruction for training as well as the observations the trained system expects at forecast time. [Aardvark Weather paper, model training and Methods](https://doi.org/10.1038/s41586-025-08897-0)

## Read the grid and station tests separately

Figure 2 scores global forecasts against ERA5 in the held-out test year, 2018. The authors compare all systems on a common 1.5° grid, coarsening the finer outputs from the US Global Forecast System (GFS) and ECMWF’s high-resolution forecast (HRES). Across the variables shown, Aardvark generally matched or improved on GFS at most lead times, with an exception for geopotential at 500 hPa. It approached HRES for most variables. Averaging errors over a common coarse grid makes the comparison possible and leaves open how well the systems resolve smaller features on their native grids. [Aardvark Weather paper, Figure 2 and Methods](https://doi.org/10.1038/s41586-025-08897-0)

Figure 5 uses observed temperature or wind speed at individual stations as the reference and scores forecasts by mean absolute error. For temperature in the contiguous United States, Aardvark matched the National Digital Forecast Database (NDFD) baseline. The NDFD combines model outputs with input from operational forecasters. The other baseline, station-corrected HRES, applies a statistical correction learned for each station. A regional score summarizes performance across the stations included in that test. If you care about one station or a particular lead time, look for evidence at that level. [Aardvark Weather paper, Figure 5 and Methods](https://doi.org/10.1038/s41586-025-08897-0)

## Keep the benchmark with the claim

Here is the record I would save for the grid result. Use one row per test if a paper reports results on several scales.

| Field | Worked example |
| --- | --- |
| Task | Generate global weather forecasts from observations. |
| Test and reference | Held-out year 2018. Verify on a common 1.5° grid against ERA5. |
| Score and baselines | Latitude-weighted root mean square error by variable and lead time. Compare with persistence, climatology, GFS and HRES. |
| Result | Generally comparable to or below GFS error for most lead times in Figure 2, with the 500 hPa geopotential exception. Most variables approached HRES performance. |
| Open question | How would the comparison change at a finer grid spacing or for a specific high-impact event? |
| Source | [Figure 2 and Methods in the original paper](https://doi.org/10.1038/s41586-025-08897-0) |

The next time you enter a result in a dataset or cite it in a report, save the test alongside the headline result. Someone can then follow the link, find the same comparison in the paper and decide whether it fits their question.
