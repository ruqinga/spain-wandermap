// Chinese titles and short descriptions for new calendar events, written by Claude in one request.
// Returns a Map from event id to {title, summary}; on any failure it logs and returns what it has,
// so the calendar still updates and the untranslated events show in Spanish.
import Anthropic from '@anthropic-ai/sdk';

const system = `You write the Chinese (Simplified) text for a travel app's event calendar in Alicante, Spain.
For each event you get its Spanish title, venue and description from the city tourism office.
Return for each one:
- title: a natural Chinese title. Keep venue and artist names readable: put well-known venues in Chinese if they have a common name (圣芭芭拉城堡), otherwise keep the original (Las Cigarreras, MACA, MARQ) in brackets or as is.
- summary: one or two Chinese sentences, at most about 90 characters, saying what it is and the practical facts a visitor needs when the text gives them: dates or times, price or free entry, booking, place.
Use only facts in the given text. Do not add advice or opinions.`;

const schema = {
  type: 'object',
  properties: {
    events: {
      type: 'array',
      items: {
        type: 'object',
        properties: {id: {type: 'string'}, title: {type: 'string'}, summary: {type: 'string'}},
        required: ['id', 'title', 'summary'],
        additionalProperties: false
      }
    }
  },
  required: ['events'],
  additionalProperties: false
};

export async function translateEvents(events) {
  const result = new Map();
  const client = new Anthropic();
  try {
    const response = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      // If a safety classifier declines, the API retries on a fallback model it picks.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: {effort: 'low', format: {type: 'json_schema', schema}},
      system,
      messages: [{role: 'user', content: JSON.stringify(events)}]
    });
    if (response.stop_reason === 'refusal') {
      console.warn('Translation declined:', response.stop_details?.category);
      return result;
    }
    if (response.stop_reason === 'max_tokens') console.warn('Translation cut off; keeping the complete part.');
    const text = response.content.find(block => block.type === 'text')?.text;
    for (const item of JSON.parse(text).events) {
      if (item.title && item.summary) result.set(item.id, {title: item.title.trim(), summary: item.summary.trim()});
    }
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) console.warn('Translation skipped: the API key was rejected.');
    else if (error instanceof Anthropic.RateLimitError) console.warn('Translation skipped: rate limited.');
    else if (error instanceof Anthropic.APIError) console.warn(`Translation skipped: API error ${error.status}.`, error.message);
    else if (error instanceof SyntaxError) console.warn('Translation skipped: the reply was not valid JSON.');
    else throw error;
  }
  console.log(`Translated ${result.size} of ${events.length} new events.`);
  return result;
}
