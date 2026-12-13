# Airshift

Airshift helps households and community groups plan around outdoor air pollution in eight Indian cities. It pairs a modeled air-quality outlook with a daily routine for travel, home, and shared activities.

Try the [Airshift demo](https://airshift-aq.vercel.app/). For project inquiries, see the portfolio of maintainer [Umar Al Mukhtar Ibrahimkutty](https://umaralmukhtar.dev/).

## Run locally

```sh
python -m http.server 8477 --directory public
```

Open http://localhost:8477. Choose a city to see the current US AQI, PM₂.₅, and up to 12 hours of modeled AQI. Choose a travel mode and household, then make a plan. Use the labeled practice scenario to try a smog day independently of current conditions.

To run the tests, use `node --test` in this directory. To deploy, serve the `public/` directory as a static site over HTTPS. There is no server, database, or API key.

## How the AI works

With on-device AI enabled, Transformers.js loads the quantized SmolLM2 135M Instruct model into a browser worker. The first run needs a roughly 140 MB model download plus the browser inference runtime. The app sends a short prompt to that local model containing the selected city, the forecast, travel preferences, and three plans that fit those constraints. The model chooses one plan. Only a recognized option is accepted, so model text cannot introduce new advice, measurements, or links. The result reveals the prompt and choice. Routine inputs stay in the browser.

Users can opt out of the download. Airshift labels plans made by its rules-based fallback. On older devices or slow networks, that option is faster.

## Data and limitations

- Outdoor air estimates come from [Open-Meteo and CAMS](https://open-meteo.com/en/docs/air-quality-api). The selected city's coordinates are sent to Open-Meteo. Readings are modeled, and local monitoring and advisories may differ.
- Categories follow the [US AQI scale](https://www.airnow.gov/aqi/aqi-basics/). The app does not measure indoor air, predict personal exposure, or give a clearance to go outside.
- Indoor particle-source and filtration suggestions use [EPA indoor air guidance](https://www.epa.gov/emergencies-iaq/emergencies-and-indoor-air-quality-iaq).
- Practice data is simulated and marked separately.
- The [SmolLM2 model](https://huggingface.co/HuggingFaceTB/SmolLM2-135M-Instruct) is loaded through its [ONNX conversion](https://huggingface.co/onnx-community/SmolLM2-135M-Instruct-ONNX-MHA). Model weights are downloaded at runtime and are outside the repository.
