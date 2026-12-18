export const SIMULATION_SCENARIOS = [
  { id: 'very_high', label: 'Very High (< 500 m)', color: '#ef4444' },
  { id: 'high', label: 'High (650 m)', color: '#f97316' },
  { id: 'moderate', label: 'Moderate (1,450 m)', color: '#f59e0b' },
  { id: 'low', label: 'Low (4,800 m)', color: '#22c55e' },
  { id: 'stale', label: 'Stale Data', color: '#eab308' },
  { id: 'unavailable', label: 'Unavailable Visibility', color: '#94a3b8' },
];

const DEFAULT_COORDS = {
  start: { name: 'New Delhi', lat: 28.6139, lon: 77.209 },
  destination: { name: 'Agra', lat: 27.1767, lon: 78.0081 },
  geometry: [
    [28.6139, 77.209],
    [28.35, 77.38],
    [27.95, 77.58],
    [27.55, 77.78],
    [27.1767, 78.0081],
  ],
  distance_km: 201.1,
  duration_min: 195,
};

export function buildSimulatedAnalysis(scenarioId, existingAnalysis = null) {
  const now = new Date();
  const isStale = scenarioId === 'stale';
  const updatedAt = isStale
    ? new Date(now.getTime() - 165 * 60000).toISOString()
    : now.toISOString();

  const configs = {
    very_high: {
      riskLevel: 'Very High',
      visibilityM: 320,
      tempC: 8.4,
      humidity: 98,
      wind: 3.2,
      condition: 'Dense fog',
      summary:
        'Severe low visibility (< 500 m). Dense fog hazard; consider delaying travel.',
      recs: [
        {
          title: 'Consider delaying travel',
          detail:
            'Estimated visibility is below 500 m. Postpone non-essential travel until conditions improve.',
          priority: 'critical',
        },
        {
          title: 'Reduce speed significantly',
          detail:
            'Drive well below the posted speed limit so you can stop within the distance you can see ahead.',
          priority: 'critical',
        },
        {
          title: 'Use low-beam headlights and fog lights',
          detail: 'Avoid high beams, which reflect off fog droplets and worsen glare.',
          priority: 'high',
        },
        {
          title: 'Maintain a safe following distance and avoid sudden braking',
          detail: 'Leave extra stopping room and decelerate smoothly.',
          priority: 'high',
        },
      ],
    },
    high: {
      riskLevel: 'High',
      visibilityM: 650,
      tempC: 10.6,
      humidity: 94,
      wind: 5.4,
      condition: 'Fog',
      summary: 'Poor visibility (500–1,000 m). Significant fog risk along route.',
      recs: [
        {
          title: 'Reduce speed in poor visibility',
          detail: 'Visibility between 500 m and 1,000 m leaves less reaction time; slow down.',
          priority: 'high',
        },
        {
          title: 'Use appropriate vehicle lights',
          detail: 'Turn on low-beam headlights and fog lights if equipped. Do not use high beams.',
          priority: 'high',
        },
        {
          title: 'Maintain a safe following distance',
          detail: 'Double your normal following gap and watch road edge markings.',
          priority: 'high',
        },
      ],
    },
    moderate: {
      riskLevel: 'Moderate',
      visibilityM: 1450,
      tempC: 13.8,
      humidity: 88,
      wind: 7.5,
      condition: 'Mist / Overcast',
      summary: 'Reduced visibility (1,000–2,000 m). Light fog or mist possible.',
      recs: [
        {
          title: 'Reduce speed in patchy mist or fog',
          detail: 'Visibility can drop suddenly in low-lying stretches and river crossings.',
          priority: 'medium',
        },
        {
          title: 'Use low-beam headlights & avoid sudden braking',
          detail: 'Stay visible to oncoming traffic and scan ahead for brake lights.',
          priority: 'medium',
        },
      ],
    },
    low: {
      riskLevel: 'Low',
      visibilityM: 4800,
      tempC: 19.5,
      humidity: 62,
      wind: 11.2,
      condition: 'Mainly clear',
      summary: 'Good visibility (> 2,000 m). Minimal fog risk expected.',
      recs: [
        {
          title: 'Maintain standard safe driving habits',
          detail: 'Visibility is above 2,000 m; watch for localized ground fog near water bodies.',
          priority: 'low',
        },
      ],
    },
    stale: {
      riskLevel: 'Moderate',
      visibilityM: 1600,
      tempC: 12.1,
      humidity: 89,
      wind: 6.0,
      condition: 'Fog',
      summary: 'Reduced visibility (1,000–2,000 m) based on an older observation.',
      recs: [
        {
          title: 'Refresh weather data before traveling',
          detail:
            'The latest weather observation is stale (165 minutes old). Re-check conditions closer to departure.',
          priority: 'high',
        },
        {
          title: 'Reduce speed and maintain safe spacing',
          detail: 'Treat patchy mist cautiously until fresh visibility data is confirmed.',
          priority: 'medium',
        },
      ],
    },
    unavailable: {
      riskLevel: 'Unavailable',
      visibilityM: null,
      tempC: 14.0,
      humidity: 85,
      wind: 6.8,
      condition: 'Overcast',
      summary:
        'Visibility data is unavailable from the weather provider. Cannot calculate a reliable fog-risk rating.',
      recs: [
        {
          title: 'Verify local visibility before departure',
          detail:
            'Visibility data is currently unavailable. Check local traffic advisories and visual conditions outside before starting your trip.',
          priority: 'high',
        },
      ],
    },
  };

  const cfg = configs[scenarioId] || configs.high;
  const start = existingAnalysis?.start || DEFAULT_COORDS.start;
  const destination = existingAnalysis?.destination || DEFAULT_COORDS.destination;
  const geometry = existingAnalysis?.route?.geometry?.length
    ? existingAnalysis.route.geometry
    : DEFAULT_COORDS.geometry;

  const baseCheckpoints = existingAnalysis?.checkpoints?.length
    ? existingAnalysis.checkpoints
    : [
        { index: 0, name: `Start: ${start.name}`, role: 'start', lat: 28.6139, lon: 77.209 },
        { index: 1, name: 'Checkpoint 1 (25% of route)', role: 'waypoint', lat: 28.25, lon: 77.42 },
        { index: 2, name: 'Checkpoint 2 (50% of route)', role: 'waypoint', lat: 27.89, lon: 77.61 },
        { index: 3, name: 'Checkpoint 3 (75% of route)', role: 'waypoint', lat: 27.53, lon: 77.81 },
        { index: 4, name: `Destination: ${destination.name}`, role: 'destination', lat: 27.1767, lon: 78.0081 },
      ];

  const checkpoints = baseCheckpoints.map((cp, idx) => {
    const isWorst = idx === Math.floor(baseCheckpoints.length / 2);
    const vis =
      cfg.visibilityM === null
        ? null
        : isWorst
        ? cfg.visibilityM
        : Math.round(cfg.visibilityM * (idx === 0 ? 1.55 : 1.25));
    let cpRisk = cfg.riskLevel;
    if (vis !== null) {
      if (vis > 2000) cpRisk = 'Low';
      else if (vis >= 1000) cpRisk = 'Moderate';
      else if (vis >= 500) cpRisk = 'High';
      else cpRisk = 'Very High';
    }
    return {
      ...cp,
      updated_at: updatedAt,
      freshness: { is_stale: isStale, status: isStale ? 'stale' : 'fresh' },
      weather: {
        temperature_c: Number((cfg.tempC + (idx === 0 ? 0.8 : -0.4)).toFixed(1)),
        humidity_pct: cfg.humidity,
        wind_speed_kmh: cfg.wind,
        condition: cfg.condition,
        visibility_m: vis,
      },
      risk: {
        risk_level: cpRisk,
        visibility_m: vis,
        visibility_available: vis !== null,
      },
    };
  });

  const hourly = Array.from({ length: 12 }, (_, idx) => {
    const t = new Date(now.getTime() + idx * 3600000);
    const vis =
      cfg.visibilityM === null
        ? null
        : Math.round(cfg.visibilityM * (1 + idx * 0.14));
    let hRisk = 'Unavailable';
    if (vis !== null) {
      if (vis > 2000) hRisk = 'Low';
      else if (vis >= 1000) hRisk = 'Moderate';
      else if (vis >= 500) hRisk = 'High';
      else hRisk = 'Very High';
    }
    return {
      time: t.toISOString(),
      temperature_c: Number((cfg.tempC + idx * 0.6).toFixed(1)),
      humidity_pct: Math.max(45, cfg.humidity - idx * 3),
      condition: idx > 5 && cfg.visibilityM !== null ? 'Mainly clear' : cfg.condition,
      visibility_m: vis,
      risk_level: hRisk,
      visibility_available: vis !== null,
    };
  });

  const riskChanges = [];
  for (let i = 1; i < hourly.length; i += 1) {
    if (hourly[i].risk_level !== hourly[i - 1].risk_level) {
      riskChanges.push({
        time: hourly[i].time,
        from_risk: hourly[i - 1].risk_level,
        to_risk: hourly[i].risk_level,
        condition: hourly[i].condition,
        visibility_m: hourly[i].visibility_m,
      });
    }
  }

  return {
    is_simulated: true,
    simulation_id: scenarioId,
    start,
    destination,
    route: {
      provider: existingAnalysis?.route?.provider || 'Simulated Corridor Preview',
      fallback_used: false,
      distance_km: existingAnalysis?.route?.distance_km ?? DEFAULT_COORDS.distance_km,
      duration_min: existingAnalysis?.route?.duration_min ?? DEFAULT_COORDS.duration_min,
      geometry,
    },
    checkpoints,
    current_weather: checkpoints[0].weather,
    overall_risk: {
      risk_level: cfg.riskLevel,
      visibility_m: cfg.visibilityM,
      visibility_available: cfg.visibilityM !== null,
      worst_checkpoint: checkpoints[Math.floor(checkpoints.length / 2)].name,
      summary: cfg.summary,
      factors: [
        cfg.visibilityM !== null
          ? `Simulated visibility: ${cfg.visibilityM.toLocaleString()} m`
          : 'Simulated missing visibility measurement',
        `Humidity: ${cfg.humidity}% · Condition: ${cfg.condition}`,
        'Simulation Mode active (demo preview, not live road conditions)',
      ],
      disclaimer:
        'Simulated preview using initial WinterShield AI project-design thresholds, not live weather or official road-safety standards.',
    },
    recommendations: cfg.recs,
    forecast: {
      location_name: checkpoints[Math.floor(checkpoints.length / 2)].name,
      hourly,
      risk_changes: riskChanges,
    },
    data_freshness: {
      source: 'WinterShield AI Simulator',
      updated_at: updatedAt,
      is_stale: isStale,
      status: isStale ? 'stale' : 'fresh',
      age_minutes: isStale ? 165 : 1,
      warning: isStale
        ? 'Simulated stale weather data (165 minutes old). Refresh before making travel decisions.'
        : null,
    },
  };
}

export const CLEARAIR_SIM_SCENARIOS = [
  { id: 'mixed_campus', label: 'Compare Clean vs Polluted', color: '#22c55e' },
  { id: 'winter_smog', label: 'Heavy Winter Smog (AQI 195)', color: '#ef4444' },
  { id: 'stale_aqi', label: 'Old / Stale AQI Reading', color: '#f59e0b' },
];

export function buildSimulatedAirQuality(scenarioId = 'mixed_campus') {
  const now = new Date();
  const freshIso = new Date(now.getTime() - 12 * 60000).toISOString();
  const staleIso = new Date(now.getTime() - 170 * 60000).toISOString();

  const datasets = {
    mixed_campus: [
      {
        rank: 1,
        name: 'University Botanical Park',
        us_aqi: 44,
        pm2_5: 10.8,
        pm10: 21.4,
        updated_at: freshIso,
        freshness: { is_stale: false, status: 'fresh', age_minutes: 12 },
        category: 'Good',
        color: '#22c55e',
        advisability: 'Advisable',
        practice_recommended: true,
        health_message:
          'Air quality is clean. Great conditions for outdoor sports, walking, and campus travel.',
        tips: [
          'Normal outdoor sports practice and running are safe.',
          'Best nearby location for student athletics today.',
        ],
      },
      {
        rank: 2,
        name: 'North Sports Ground',
        us_aqi: 82,
        pm2_5: 26.5,
        pm10: 49.0,
        updated_at: freshIso,
        freshness: { is_stale: false, status: 'fresh', age_minutes: 12 },
        category: 'Moderate',
        color: '#f59e0b',
        advisability: 'Advisable with Caution',
        practice_recommended: true,
        health_message:
          'Air quality is acceptable for most students; sensitive individuals should take breaks.',
        tips: ['Keep inhalers nearby if sensitive to dust or winter haze.'],
      },
      {
        rank: 3,
        name: 'Highway Ring Road Junction',
        us_aqi: 164,
        pm2_5: 79.2,
        pm10: 138.6,
        updated_at: freshIso,
        freshness: { is_stale: false, status: 'fresh', age_minutes: 12 },
        category: 'Unhealthy',
        color: '#ef4444',
        advisability: 'Not Advisable',
        practice_recommended: false,
        health_message:
          'Elevated winter pollution near traffic. Avoid outdoor sports here.',
        tips: ['Move practice to University Botanical Park or an indoor court.'],
      },
    ],
    winter_smog: [
      {
        rank: 1,
        name: 'East Campus Field',
        us_aqi: 172,
        pm2_5: 88.4,
        pm10: 155.0,
        updated_at: freshIso,
        freshness: { is_stale: false, status: 'fresh', age_minutes: 12 },
        category: 'Unhealthy',
        color: '#ef4444',
        advisability: 'Not Advisable',
        practice_recommended: false,
        health_message:
          'Elevated winter pollution across nearby areas. Outdoor sports practice is not advisable; move activities indoors.',
        tips: [
          'Reschedule outdoor sports practice to an indoor gym.',
          'Wear an N95 mask if walking between buildings.',
        ],
      },
      {
        rank: 2,
        name: 'Central Market Crossing',
        us_aqi: 215,
        pm2_5: 132.0,
        pm10: 210.5,
        updated_at: freshIso,
        freshness: { is_stale: false, status: 'fresh', age_minutes: 12 },
        category: 'Very Unhealthy',
        color: '#a855f7',
        advisability: 'Avoid Outdoors',
        practice_recommended: false,
        health_message:
          'Poor winter air quality poses health risks for everyone. Avoid outdoor exertion.',
        tips: ['Cancel outdoor workouts and keep indoor ventilation filtered.'],
      },
    ],
    stale_aqi: [
      {
        rank: 1,
        name: 'Campus Main Quad',
        us_aqi: 68,
        pm2_5: 20.1,
        pm10: 42.3,
        updated_at: staleIso,
        freshness: {
          is_stale: true,
          status: 'stale',
          age_minutes: 170,
          warning: 'AQI reading is 170 minutes old (stale) and may no longer reflect current air quality.',
        },
        category: 'Moderate',
        color: '#f59e0b',
        advisability: 'Advisable with Caution',
        practice_recommended: true,
        health_message:
          'Reading is old/stale. Verify fresh air quality before starting intense outdoor sports.',
        tips: [
          'Reading is stale/old — refresh or check local visibility before intense exertion.',
        ],
      },
      {
        rank: 2,
        name: 'South Hostel Gate',
        us_aqi: null,
        pm2_5: null,
        pm10: null,
        updated_at: null,
        freshness: { is_stale: true, status: 'unknown', age_minutes: null },
        category: 'Unavailable',
        color: '#94a3b8',
        advisability: 'Unavailable',
        practice_recommended: null,
        health_message:
          'AQI reading is unavailable for this sensor. Check nearby stations or practice indoors.',
        tips: ['Do not rely on missing readings.'],
      },
    ],
  };

  const locations = datasets[scenarioId] || datasets.mixed_campus;
  return {
    is_simulated: true,
    source: 'ClearAir Simulator',
    fetched_at: now.toISOString(),
    locations,
    best_location: locations[0],
    any_stale: locations.some((l) => l.freshness?.is_stale),
    disclaimer:
      'Simulated ClearAir preview for demonstration. Switch to Live Weather for real Open-Meteo air quality readings.',
  };
}

export const COLD_WAVE_SIM_SCENARIOS = [
  { id: 'severe', label: 'Severe Cold Wave (-2 °C)', color: '#ef4444' },
  { id: 'cold_alert', label: 'Cold Wave Alert (3.5 °C)', color: '#f97316' },
  { id: 'chilly', label: 'Chilly Night (9 °C)', color: '#f59e0b' },
];

export function buildSimulatedColdWave(scenarioId = 'cold_alert') {
  const nowIso = new Date().toISOString();
  const configs = {
    severe: {
      temp: -1.8,
      feels: -5.2,
      min24: -3.4,
      max24: 4.0,
      wind: 19.5,
      humidity: 86,
      condition: 'Clear freezing sky',
      level: 'Severe Cold Wave',
      color: '#ef4444',
      summary:
        'Freezing or sub-zero conditions expected (effective min -5.2 °C). High risk of hypothermia and cold stress.',
      clothing: [
        { item: 'Thermal base layer', detail: 'Wear moisture-wicking thermal top and bottoms.' },
        { item: 'Insulated winter coat', detail: 'Heavy down or padded coat with windproof shell.' },
        { item: 'Wool cap, scarf, and insulated gloves', detail: 'Cover ears, neck, and fingers.' },
        { item: 'Thick wool socks and waterproof boots', detail: 'Keep feet dry and insulated.' },
      ],
      reminders: [
        {
          group: 'Elderly relatives & neighbors living alone',
          cadence: 'Every 2–4 hours',
          action: 'Call or visit to confirm indoor heating, warm blankets, and hot meals.',
        },
        {
          group: 'Infants, young children & asthma patients',
          cadence: 'Every 2–4 hours',
          action: 'Keep sleeping rooms safely heated and monitor breathing comfort.',
        },
      ],
    },
    cold_alert: {
      temp: 4.2,
      feels: 1.8,
      min24: 2.1,
      max24: 11.4,
      wind: 14.0,
      humidity: 88,
      condition: 'Fog / Chilly mist',
      level: 'Cold Wave Alert',
      color: '#f97316',
      summary:
        'Cold wave conditions (effective min 1.8 °C). Extra winter layers, heated shelter access, and vulnerable-person check-ins advised.',
      clothing: [
        { item: 'Thermal base layer', detail: 'Wear thermal innerwear under regular clothes.' },
        { item: 'Insulated winter coat', detail: 'Use a warm padded jacket to trap body heat.' },
        { item: 'Wool cap, scarf, and gloves', detail: 'Protect extremities during early morning travel.' },
      ],
      reminders: [
        {
          group: 'Elderly relatives & neighbors living alone',
          cadence: 'Every 4–6 hours',
          action: 'Confirm warm bedding, closed drafts, and heated living spaces.',
        },
        {
          group: 'Outdoor workers & unhoused community members',
          cadence: 'Before nightfall',
          action: 'Share warm clothing and direct anyone in need to nearby warming shelters.',
        },
      ],
    },
    chilly: {
      temp: 9.5,
      feels: 8.2,
      min24: 7.4,
      max24: 16.5,
      wind: 9.0,
      humidity: 76,
      condition: 'Partly cloudy',
      level: 'Chilly / Precaution',
      color: '#f59e0b',
      summary:
        'Chilly winter weather (effective min 7.4 °C). Wear warm outer layers during early morning and night hours.',
      clothing: [
        { item: 'Warm sweater or fleece mid-layer', detail: 'Layer over a long-sleeve shirt.' },
        { item: 'Wind-resistant jacket', detail: 'Blocks cool evening breezes.' },
      ],
      reminders: [
        {
          group: 'Elderly & medically vulnerable individuals',
          cadence: 'Evening & early morning',
          action: 'Check in once before bedtime to confirm warm bedding.',
        },
      ],
    },
  };

  const cfg = configs[scenarioId] || configs.cold_alert;
  return {
    is_simulated: true,
    source: 'Cold Wave Simulator',
    location: { name: 'Shimla (Simulated)', lat: 31.1048, lon: 77.1734 },
    updated_at: nowIso,
    freshness: { status: 'fresh', age_minutes: 1, is_stale: false },
    temperature: {
      current_c: cfg.temp,
      feels_like_c: cfg.feels,
      min_24h_c: cfg.min24,
      max_24h_c: cfg.max24,
      min_feels_24h_c: cfg.feels,
      humidity_pct: cfg.humidity,
      wind_speed_kmh: cfg.wind,
      condition: cfg.condition,
    },
    alert: {
      alert_level: cfg.level,
      color: cfg.color,
      summary: cfg.summary,
      requires_precaution: true,
    },
    clothing_recommendations: cfg.clothing,
    vulnerable_checkins: cfg.reminders,
    shelters: {
      source: 'Sample Shelter Directory',
      available: true,
      shelters: [
        {
          name: 'Municipal Winter Night Shelter',
          type: 'Night / Emergency Shelter',
          address: 'Mall Road Community Block',
          distance_km: 1.4,
          phone: '112 / Local Helpline',
          map_url: 'https://www.openstreetmap.org/?mlat=31.1048&mlon=77.1734#map=15/31.1048/77.1734',
        },
        {
          name: 'District Community Warming Center',
          type: 'Community Warming Center',
          address: 'Station Road Hall',
          distance_km: 2.8,
          phone: null,
          map_url: 'https://www.openstreetmap.org/?mlat=31.11&mlon=77.18#map=15/31.11/77.18',
        },
      ],
      note: null,
    },
    disclaimer:
      'Simulated Cold Wave preview for demonstration. Switch to Live Mode for real Open-Meteo and OpenStreetMap shelter data.',
  };
}
