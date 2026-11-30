// The only file that talks to the web search provider (Tavily).

const SEARCH_URL = 'https://api.tavily.com/search';

const providerError = (message) => Object.assign(new Error(message), { fromProvider: true });

// Returns a list of { title, url, content } from the web
export async function searchWeb(query, { maxResults = 8 } = {}) {
  const key = process.env.TAVILY_API_KEY;
  if (!key) throw providerError('Web search is not configured on the server.');

  let res;
  try {
    res = await fetch(SEARCH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(20000), // give up after 20 seconds
      body: JSON.stringify({
        query,
        search_depth: 'basic', // 1 credit per search
        max_results: maxResults,
        include_answer: false,
      }),
    });
  } catch (err) {
    console.error('Search request failed:', err.name, err.message);
    throw providerError(
      err.name === 'TimeoutError'
        ? 'The search took too long. Please try again.'
        : 'Could not reach the search service. Please try again.'
    );
  }

  if (!res.ok) {
    // Log the details on the server, but never send them to the user
    console.error('Search API error:', res.status, await res.text());
    throw providerError(
      res.status === 429
        ? 'The search service is busy right now. Please try again in a minute.'
        : 'The search service could not complete this request.'
    );
  }

  const data = await res.json();
  return (data.results || []).map((r) => ({
    title: String(r.title || ''),
    url: String(r.url || ''),
    content: String(r.content || ''),
  }));
}