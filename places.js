/**
 * 장소봇 Vercel 서버리스 API
 * 파일 위치: /api/places.js
 * 
 * 기능:
 * - ChatGPT 자연어 분석
 * - 카카오맵 장소 검색  
 * - 영업시간 필터링
 * - 거리순 정렬
 */

// 메인 핸들러 함수
export default async function handler(req, res) {
    // CORS 헤더 설정 (모든 도메인 허용)
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Max-Age', '86400');
    
    // OPTIONS 요청 처리 (CORS preflight)
    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }
    
    // POST 요청만 허용
    if (req.method !== 'POST') {
        return res.status(405).json({ 
            success: false, 
            error: 'Method not allowed. Use POST.' 
        });
    }
    
    try {
        console.log('API 요청 수신:', req.body);
        
        const { action, message, keyword, latitude, longitude, radius } = req.body;
        
        // 필수 파라미터 검증
        if (!action) {
            return res.status(400).json({ 
                success: false, 
                error: 'Missing required parameter: action' 
            });
        }
        
        // 환경변수에서 API 키 가져오기
        const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
        const KAKAO_API_KEY = process.env.KAKAO_API_KEY;
        
        console.log('Environment check:', {
            hasOpenAI: !!OPENAI_API_KEY,
            hasKakao: !!KAKAO_API_KEY
        });
        
        if (action === 'analyze') {
            // ChatGPT 자연어 분석
            if (!message) {
                return res.status(400).json({ 
                    success: false, 
                    error: 'Missing required parameter: message' 
                });
            }
            
            if (!OPENAI_API_KEY) {
                return res.status(500).json({ 
                    success: false, 
                    error: 'OpenAI API key not configured' 
                });
            }
            
            console.log('ChatGPT 분석 시작:', message);
            const analysisResult = await analyzeNaturalLanguage(message, OPENAI_API_KEY);
            console.log('ChatGPT 분석 결과:', analysisResult);
            
            return res.json(analysisResult);
            
        } else if (action === 'search') {
            // 카카오맵 장소 검색
            if (!keyword || !latitude || !longitude) {
                return res.status(400).json({ 
                    success: false, 
                    error: 'Missing required parameters: keyword, latitude, longitude' 
                });
            }
            
            if (!KAKAO_API_KEY) {
                return res.status(500).json({ 
                    success: false, 
                    error: 'Kakao API key not configured' 
                });
            }
            
            console.log('카카오맵 검색 시작:', { keyword, latitude, longitude, radius });
            const searchResult = await searchKakaoPlaces(
                keyword, 
                latitude, 
                longitude, 
                radius || 10000, 
                KAKAO_API_KEY
            );
            console.log('카카오맵 검색 결과:', searchResult);
            
            return res.json(searchResult);
            
        } else {
            return res.status(400).json({ 
                success: false, 
                error: 'Invalid action. Use "analyze" or "search".' 
            });
        }
        
    } catch (error) {
        console.error('API 전체 오류:', error);
        return res.status(500).json({ 
            success: false, 
            error: 'Internal server error',
            details: process.env.NODE_ENV === 'development' ? error.message : 'Server error'
        });
    }
}

/**
 * ChatGPT를 이용한 자연어 분석
 * @param {string} message - 분석할 메시지
 * @param {string} apiKey - OpenAI API 키
 * @returns {Object} 분석 결과
 */
async function analyzeNaturalLanguage(message, apiKey) {
    try {
        const systemPrompt = `사용자의 메시지를 분석해서 찾고 있는 장소 유형을 정확히 하나의 키워드로 추출하세요.

다음 키워드 중 하나만 답변하세요:
- 식당 (밥, 점심, 저녁, 맛집, 배고픔 관련)
- 카페 (커피, 공부, 디저트 관련)  
- 병원 (아픔, 진료, 의사 관련)
- 약국 (약, 두통, 감기, 약품 관련)
- 응급실 (응급, 위급, 심각한 상황)
- ATM (돈, 현금, 인출, 카드 관련)
- 주유소 (기름, 주유, 연료 관련)
- 마트 (장보기, 쇼핑, 생필품 관련)
- 편의점 (간단한 구매, 24시간 관련)
- 은행 (금융, 대출, 계좌 관련)
- 관공서 (민원, 서류, 행정 관련)
- 학원 (공부, 교육, 수업 관련)
- 헬스장 (운동, 체력, 건강 관련)
- 미용실 (머리, 컷, 스타일 관련)
- 세탁소 (빨래, 드라이클리닝 관련)

단어 하나만 답변하세요.`;

        const response = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: 'gpt-3.5-turbo',
                messages: [
                    {
                        role: 'system',
                        content: systemPrompt
                    },
                    {
                        role: 'user',
                        content: message
                    }
                ],
                max_tokens: 20,
                temperature: 0.2,
                top_p: 1,
                frequency_penalty: 0,
                presence_penalty: 0
            })
        });
        
        if (!response.ok) {
            const errorText = await response.text();
            console.error('OpenAI API 응답 오류:', response.status, errorText);
            throw new Error(`OpenAI API error: ${response.status} - ${errorText}`);
        }
        
        const data = await response.json();
        const keyword = data.choices[0]?.message?.content?.trim();
        
        console.log('ChatGPT 원본 응답:', data.choices[0]?.message?.content);
        
        // 유효한 키워드인지 검증
        const validKeywords = [
            '식당', '카페', '병원', '약국', '응급실', 'ATM', '주유소', '마트', 
            '편의점', '은행', '관공서', '학원', '헬스장', '미용실', '세탁소'
        ];
        
        if (keyword && validKeywords.includes(keyword)) {
            return { 
                success: true, 
                keyword: keyword,
                originalMessage: message
            };
        } else {
            console.log('유효하지 않은 키워드:', keyword);
            return { 
                success: false, 
                error: 'Could not extract valid keyword',
                extractedText: keyword
            };
        }
        
    } catch (error) {
        console.error('ChatGPT 분석 오류:', error);
        return { 
            success: false, 
            error: `Analysis failed: ${error.message}` 
        };
    }
}

/**
 * 카카오맵 장소 검색
 * @param {string} keyword - 검색 키워드
 * @param {number} latitude - 위도
 * @param {number} longitude - 경도
 * @param {number} radius - 검색 반경 (미터)
 * @param {string} apiKey - 카카오 API 키
 * @returns {Object} 검색 결과
 */
async function searchKakaoPlaces(keyword, latitude, longitude, radius, apiKey) {
    try {
        // 카카오 로컬 검색 API URL 구성
        const url = `https://dapi.kakao.com/v2/local/search/keyword.json` +
                   `?query=${encodeURIComponent(keyword)}` +
                   `&x=${longitude}` +
                   `&y=${latitude}` +
                   `&radius=${radius}` +
                   `&sort=distance` +
                   `&size=15`;
        
        console.log('카카오 API 요청 URL:', url);
        
        const response = await fetch(url, {
            method: 'GET',
            headers: {
                'Authorization': `KakaoAK ${apiKey}`,
                'Content-Type': 'application/json'
            }
        });
        
        if (!response.ok) {
            const errorText = await response.text();
            console.error('카카오 API 응답 오류:', response.status, errorText);
            throw new Error(`Kakao API error: ${response.status} - ${errorText}`);
        }
        
        const data = await response.json();
        console.log('카카오 API 원본 응답:', data);
        
        if (!data.documents || data.documents.length === 0) {
            return { 
                success: true, 
                places: [], 
                message: `"${keyword}" 검색 결과가 없습니다.`,
                total: 0
            };
        }
        
        // 현재 시간 정보
        const now = new Date();
        const currentHour = now.getHours();
        const currentMinute = now.getMinutes();
        const currentDay = now.getDay(); // 0=일요일, 1=월요일...
        
        console.log('현재 시간:', { currentHour, currentMinute, currentDay });
        
        // 결과 처리 및 포맷팅
        const places = data.documents.map((place, index) => {
            const distance = parseInt(place.distance);
            let distanceText;
            
            // 거리 포맷팅
            if (distance < 1000) {
                distanceText = distance + 'm';
            } else {
                distanceText = (distance / 1000).toFixed(1) + 'km';
            }
            
            // 영업시간 추정 로직
            const businessHours = estimateBusinessHours(keyword, currentHour, currentDay);
            
            // 카카오맵 링크 생성
            const mapUrl = `https://map.kakao.com/link/map/${encodeURIComponent(place.place_name)},${place.y},${place.x}`;
            
            return {
                id: place.id || index,
                name: place.place_name,
                address: place.road_address_name || place.address_name,
                phone: place.phone || '',
                distance: distanceText,
                distanceMeters: distance,
                latitude: parseFloat(place.y),
                longitude: parseFloat(place.x),
                isOpen: businessHours.isOpen,
                closeTime: businessHours.closeTime,
                rating: '', // 카카오 API에서 평점 정보 제한적
                mapUrl: mapUrl,
                categoryName: place.category_name || '',
                placeUrl: place.place_url || ''
            };
        });
        
        // 거리순 정렬 및 상위 5개만 반환
        const sortedPlaces = places
            .sort((a, b) => a.distanceMeters - b.distanceMeters)
            .slice(0, 5);
        
        return { 
            success: true, 
            places: sortedPlaces,
            total: data.documents.length,
            keyword: keyword,
            searchLocation: {
                latitude: latitude,
                longitude: longitude
            }
        };
        
    } catch (error) {
        console.error('카카오 장소 검색 오류:', error);
        return { 
            success: false, 
            error: `Search failed: ${error.message}`,
            places: []
        };
    }
}

/**
 * 키워드별 영업시간 추정
 * @param {string} keyword - 장소 키워드
 * @param {number} currentHour - 현재 시간 (0-23)
 * @param {number} currentDay - 현재 요일 (0=일요일)
 * @returns {Object} 영업시간 정보
 */
function estimateBusinessHours(keyword, currentHour, currentDay) {
    const businessRules = {
        '응급실': { 
            isOpen: true, 
            closeTime: '24시간',
            always: true 
        },
        '편의점': { 
            isOpen: true, 
            closeTime: '24시간',
            always: true 
        },
        'ATM': { 
            isOpen: true, 
            closeTime: '24시간',
            always: true 
        },
        '주유소': { 
            isOpen: currentHour >= 6 && currentHour < 24, 
            closeTime: '24:00',
            openHour: 6,
            closeHour: 24
        },
        '은행': { 
            isOpen: currentHour >= 9 && currentHour < 16 && currentDay >= 1 && currentDay <= 5, 
            closeTime: '16:00',
            openHour: 9,
            closeHour: 16,
            weekdayOnly: true
        },
        '관공서': { 
            isOpen: currentHour >= 9 && currentHour < 18 && currentDay >= 1 && currentDay <= 5, 
            closeTime: '18:00',
            openHour: 9,
            closeHour: 18,
            weekdayOnly: true
        },
        '병원': { 
            isOpen: currentHour >= 9 && currentHour < 18, 
            closeTime: '18:00',
            openHour: 9,
            closeHour: 18
        },
        '약국': { 
            isOpen: currentHour >= 9 && currentHour < 22, 
            closeTime: '22:00',
            openHour: 9,
            closeHour: 22
        },
        '카페': { 
            isOpen: currentHour >= 7 && currentHour < 22, 
            closeTime: '22:00',
            openHour: 7,
            closeHour: 22
        },
        '식당': { 
            isOpen: currentHour >= 8 && currentHour < 22, 
            closeTime: '22:00',
            openHour: 8,
            closeHour: 22
        },
        '마트': { 
            isOpen: currentHour >= 8 && currentHour < 23, 
            closeTime: '23:00',
            openHour: 8,
            closeHour: 23
        },
        '학원': { 
            isOpen: currentHour >= 14 && currentHour < 22, 
            closeTime: '22:00',
            openHour: 14,
            closeHour: 22
        },
        '헬스장': { 
            isOpen: currentHour >= 6 && currentHour < 23, 
            closeTime: '23:00',
            openHour: 6,
            closeHour: 23
        },
        '미용실': { 
            isOpen: currentHour >= 10 && currentHour < 20, 
            closeTime: '20:00',
            openHour: 10,
            closeHour: 20
        },
        '세탁소': { 
            isOpen: currentHour >= 8 && currentHour < 19, 
            closeTime: '19:00',
            openHour: 8,
            closeHour: 19
        }
    };
    
    const rule = businessRules[keyword];
    
    if (!rule) {
        // 기본값: 일반 업체 (9시-18시)
        return {
            isOpen: currentHour >= 9 && currentHour < 18,
            closeTime: '18:00'
        };
    }
    
    // 항상 영업하는 곳
    if (rule.always) {
        return {
            isOpen: true,
            closeTime: rule.closeTime
        };
    }
    
    // 평일만 영업하는 곳
    if (rule.weekdayOnly && (currentDay === 0 || currentDay === 6)) {
        return {
            isOpen: false,
            closeTime: '주말 휴무'
        };
    }
    
    return {
        isOpen: rule.isOpen,
        closeTime: rule.closeTime
    };
}