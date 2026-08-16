// 외부 날씨 API는 연동하지 않기로 결정. 현재 날짜(월) 기준 계절을 판별해
// 계절별 대표 기온(대략적인 평균값)만 보여준다.

export interface WeatherSnapshot {
  season: "봄" | "여름" | "가을" | "겨울";
  temperatureC: number;
  weatherText: string;
}

const SEASONAL_DEFAULT: Record<WeatherSnapshot["season"], { temperatureC: number; weatherText: string }> = {
  봄: { temperatureC: 15, weatherText: "맑음" },
  여름: { temperatureC: 28, weatherText: "무더움" },
  가을: { temperatureC: 16, weatherText: "선선함" },
  겨울: { temperatureC: -2, weatherText: "한파 주의" },
};

function getSeasonByMonth(month: number): WeatherSnapshot["season"] {
  if (month >= 3 && month <= 5) return "봄";
  if (month >= 6 && month <= 8) return "여름";
  if (month >= 9 && month <= 11) return "가을";
  return "겨울"; // 12, 1, 2월
}

export function getTodaySeasonalWeather(): WeatherSnapshot {
  const month = new Date().getMonth() + 1; // 0-indexed → 1~12
  const season = getSeasonByMonth(month);
  return { season, ...SEASONAL_DEFAULT[season] };
}
