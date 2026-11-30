// Ye file abhi nakli (dummy) itinerary banati hai.
// Jab backend + AI ready hoga, ye poori file hata ke API call lagayenge.

const THEMES = [
  'Arrival & First Impressions',
  'Old Quarter & Local Markets',
  'Hidden Gems & Quiet Corners',
  'Culture & Craft Trail',
  'Food Trail & Slow Evenings',
  'Day Trip Beyond the City',
  'Last Wander & Farewell',
];

const WEATHER = [
  { icon: 'wb_sunny', label: 'Sunny', temp: 24 },
  { icon: 'partly_cloudy_day', label: 'Partly cloudy', temp: 22 },
  { icon: 'cloud', label: 'Cloudy', temp: 20 },
  { icon: 'rainy', label: 'Light rain', temp: 18 },
];

export function generateDummyItinerary({ destination, days, budgetPerDay, vibes }) {
  const plan = Array.from({ length: days }, (_, i) => {
    const vibe = vibes[i % vibes.length] || 'Local Culture';

    // Din ka budget: 45% stay, baaki activities me baantna
    const stay = Math.round(budgetPerDay * 0.45);
    const rest = budgetPerDay - stay;

    return {
      day: i + 1,
      title: THEMES[i % THEMES.length],
      weather: WEATHER[i % WEATHER.length],
      stay,
      revised: null, // user ne edit kiya toh yahan uska instruction aayega
      items: [
        {
          id: `${i}-1`, time: '08:30 AM', category: 'Activities',
          title: `Morning Walk in ${destination.split(',')[0]}`,
          desc: `A quiet start, shaped around your love for ${vibe.toLowerCase()}. Beat the crowds and see the place wake up.`,
          cost: Math.round(rest * 0.35),
        },
        {
          id: `${i}-2`, time: '01:00 PM', category: 'Food',
          title: 'Local Lunch Spot',
          desc: 'A small family-run place loved by locals. Order the house special and take your time.',
          cost: Math.round(rest * 0.2),
        },
        {
          id: `${i}-3`, time: '03:30 PM', category: 'Transport',
          title: 'Scenic Transfer & Wander',
          desc: 'Move across town the slow way, with stops for photos and a short rest.',
          cost: Math.round(rest * 0.15),
        },
        {
          id: `${i}-4`, time: '07:30 PM', category: 'Food',
          title: 'Candlelit Dinner',
          desc: 'End the day with a regional dinner and a short evening stroll back.',
          cost: Math.round(rest * 0.3),
        },
      ],
    };
  });

  return { destination, days, budgetPerDay, vibes, plan };
}