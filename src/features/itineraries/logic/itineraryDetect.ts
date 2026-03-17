export function detectItineraryText(text = ''): boolean {
  const value = String(text || '').trim();
  if (!value) return false;

  const lines = value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const dayMatches = value.match(/\bDay\s*\d+\b/gi) || [];
  const hasMultiDay = dayMatches.length >= 2;

  const dayHeaderMatches = value.match(/^\s*Day\s*\d+\s*:/gim) || [];
  const hasMultiDayHeaders = dayHeaderMatches.length >= 2;

  const blockMatches = value.match(/\b(Morning|Afternoon|Evening|Night)\b/gi) || [];
  const hasMultiBlocks = blockMatches.length >= 2;

  const timeRangeMatches12h =
    value.match(/\b\d{1,2}(:\d{2})?\s?(AM|PM)\b\s?(–|-|to)\s?\b\d{1,2}(:\d{2})?\s?(AM|PM)\b/gi) || [];

  const timeRangeMatches24h = value.match(/\b\d{1,2}:\d{2}\b\s?(–|-|to)\s?\b\d{1,2}:\d{2}\b/gi) || [];
  const hasMultiTimeRanges = timeRangeMatches12h.length + timeRangeMatches24h.length >= 2;

  const hasBullets = /(^|\n)\s*[-*•]\s+/.test(value);
  const hasNumbered = /(^|\n)\s*\d+\.\s+/.test(value);

  const hasPlanVerbs =
    /\b(visit|explore|go to|head to|stop at|check out|have lunch|lunch|dinner|breakfast|walk to|spend time|start at|end at|arrive|check[-\s]*in|check[-\s]*out)\b/i.test(
      value,
    );

  const transportWords =
    value.match(
      /\b(ride|bus|jeep|jeepney|train|metro|subway|ferry|terminal|platform|transfer|route|fare|stop|station|taxi|grab|uber|tricycle|van|shuttle)\b/gi,
    ) || [];
  const transportHeavy = transportWords.length >= 6;

  const hasAnyItineraryStructure = hasMultiDay || hasMultiDayHeaders || hasMultiBlocks || hasMultiTimeRanges;
  if (transportHeavy && !hasAnyItineraryStructure) return false;

  const longEnough = value.length >= 260 || lines.length >= 10;
  const hasDays = hasMultiDay || hasMultiDayHeaders;
  const hasTimeStructure = hasMultiTimeRanges || hasMultiBlocks;
  const looksScheduled = hasBullets || hasNumbered || hasPlanVerbs;

  return hasDays && hasTimeStructure && looksScheduled && longEnough;
}