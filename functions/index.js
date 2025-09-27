// Firebase Functions - ISTP 챗봇 Gemini API 프록시 (최신 방식)
const functions = require('firebase-functions');
const cors = require('cors')({origin: true});

// 최신 환경변수 방식 사용
const { defineString } = require('firebase-functions/params');
const geminiApiKey = defineString('GEMINI_API_KEY');

// Gemini API를 안전하게 호출하는 Cloud Function
exports.chat = functions
  .region('asia-northeast3') // 서울 리전 사용 (빠른 응답)
  .https.onRequest((req, res) => {
    // CORS 헤더 적용
    cors(req, res, async () => {
      try {
        // OPTIONS 요청 처리 (CORS preflight)
        if (req.method === 'OPTIONS') {
          res.set('Access-Control-Allow-Origin', '*');
          res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
          res.set('Access-Control-Allow-Headers', 'Content-Type');
          res.status(200).send('');
          return;
        }

        // POST 요청만 허용
        if (req.method !== 'POST') {
          res.status(405).json({
            error: 'Method Not Allowed',
            message: 'Only POST requests are allowed'
          });
          return;
        }

        // 환경변수에서 API 키 가져오기 (최신 방식)
        const apiKey = geminiApiKey.value();
        
        if (!apiKey) {
          console.error('GEMINI_API_KEY environment variable not set');
          res.status(500).json({
            error: 'Server Configuration Error',
            message: 'API key not configured. Please contact administrator.'
          });
          return;
        }

        // 요청 본문에서 데이터 추출
        const { message, systemPrompt } = req.body;
        
        if (!message) {
          res.status(400).json({
            error: 'Bad Request',
            message: 'Message is required'
          });
          return;
        }

        console.log('Processing chat request:', { messageLength: message.length });

        // Gemini API 요청 데이터 구성
        const requestData = {
          contents: [{
            parts: [{
              text: systemPrompt ? `${systemPrompt}\n\n사용자 질문: "${message}"` : message
            }]
          }],
          generationConfig: {
            temperature: 0.7,
            topK: 40,
            topP: 0.95,
            maxOutputTokens: 1000,
          },
          safetySettings: [
            {
              category: "HARM_CATEGORY_HARASSMENT",
              threshold: "BLOCK_MEDIUM_AND_ABOVE"
            },
            {
              category: "HARM_CATEGORY_HATE_SPEECH", 
              threshold: "BLOCK_MEDIUM_AND_ABOVE"
            },
            {
              category: "HARM_CATEGORY_SEXUALLY_EXPLICIT",
              threshold: "BLOCK_MEDIUM_AND_ABOVE"
            },
            {
              category: "HARM_CATEGORY_DANGEROUS_CONTENT",
              threshold: "BLOCK_MEDIUM_AND_ABOVE"
            }
          ]
        };

        // Gemini API 호출
        const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-pro:generateContent?key=${apiKey}`;
        
        const response = await fetch(apiUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(requestData)
        });

        const responseData = await response.json();

        if (!response.ok) {
          console.error('Gemini API Error:', response.status, responseData);
          res.status(response.status).json({
            error: 'Gemini API Error',
            message: responseData.error?.message || 'Unknown API error',
            details: process.env.NODE_ENV === 'development' ? responseData : undefined
          });
          return;
        }

        // 응답 검증
        if (!responseData.candidates || responseData.candidates.length === 0) {
          console.error('No response generated from Gemini API');
          res.status(500).json({
            error: 'No Response Generated',
            message: 'AI did not generate a response'
          });
          return;
        }

        const generatedText = responseData.candidates[0].content.parts[0].text;

        console.log('Successfully generated response:', { 
          responseLength: generatedText.length,
          usage: responseData.usageMetadata 
        });

        // 성공 응답
        res.status(200).json({
          success: true,
          response: generatedText,
          timestamp: new Date().toISOString(),
          usage: responseData.usageMetadata || null,
          region: 'asia-northeast3'
        });

      } catch (error) {
        console.error('Firebase Function Error:', error);
        
        res.status(500).json({
          error: 'Internal Server Error',
          message: 'An unexpected error occurred',
          details: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
      }
    });
  });

// 헬스체크 함수 (선택사항)
exports.healthCheck = functions
  .region('asia-northeast3')
  .https.onRequest((req, res) => {
    res.status(200).json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      service: 'ISTP Chatbot Functions',
      region: 'asia-northeast3'
    });
  });