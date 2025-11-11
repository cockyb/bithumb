const crypto = require('crypto');
const axios = require('axios');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const querystring = require('querystring');
require('dotenv').config();

class BithumbAPI {
  constructor() {
    this.apiKey = process.env.API_KEY;
    this.secretKey = process.env.SECRET_KEY;
    this.baseUrl = 'https://api.bithumb.com';
  }

  /**
   * JWT 인증 토큰 생성 (빗썸 API v2.1.0+)
   * @param {object} params - 요청 파라미터
   * @returns {string} - Authorization 헤더 값
   */
  generateJWT(params = {}) {
    const payload = {
      access_key: this.apiKey,
      nonce: uuidv4(),
      timestamp: Date.now()
    };

    // 파라미터가 있는 경우 query_hash 추가
    if (Object.keys(params).length > 0) {
      // querystring 모듈로 URL 인코딩된 쿼리스트링 생성
      const query = querystring.encode(params);

      // SHA512 해시 생성
      const hash = crypto.createHash('sha512');
      hash.update(query, 'utf-8');
      payload.query_hash = hash.digest('hex');
      payload.query_hash_alg = 'SHA512';
    }

    // JWT 토큰 생성 (HS256 알고리즘)
    const jwtToken = jwt.sign(payload, this.secretKey, { algorithm: 'HS256' });
    return `Bearer ${jwtToken}`;
  }

  /**
   * 공통 헤더 생성
   * @param {object} params - 요청 파라미터
   * @returns {object} - 헤더 정보
   */
  generateHeaders(params = {}) {
    return {
      'Authorization': this.generateJWT(params),
      'Content-Type': 'application/json; charset=utf-8'
    };
  }

  /**
   * 전체 계좌 조회
   * @returns {Promise} - 계좌 정보
   */
  async getAccounts() {
    try {
      const endpoint = '/v1/accounts';
      const headers = this.generateHeaders();

      const response = await axios.get(`${this.baseUrl}${endpoint}`, { headers });
      return response.data;
    } catch (error) {
      console.error('계좌 조회 실패:', error.response?.data || error.message);
      throw error;
    }
  }

  /**
   * 시세 조회 (원화 마켓)
   * @param {string} market - 마켓 코드 (예: 'KRW-BTC')
   * @returns {Promise} - 시세 정보
   */
  async getTicker(market) {
    try {
      const response = await axios.get(`${this.baseUrl}/v1/ticker`, {
        params: { markets: market }
      });
      return response.data[0];
    } catch (error) {
      console.error('시세 조회 실패:', error.response?.data || error.message);
      throw error;
    }
  }

  /**
   * 주문하기
   * @param {object} orderParams - 주문 파라미터
   * @param {string} orderParams.market - 마켓 ID (예: 'KRW-BTC')
   * @param {string} orderParams.side - 주문 종류 ('bid': 매수, 'ask': 매도)
   * @param {string} orderParams.ord_type - 주문 타입 ('limit': 지정가, 'price': 시장가 매수, 'market': 시장가 매도)
   * @param {string} orderParams.price - 주문 가격 (지정가, 시장가 매수 시 필수)
   * @param {string} orderParams.volume - 주문량 (지정가, 시장가 매도 시 필수)
   * @returns {Promise} - 주문 결과
   */
  async createOrder(orderParams) {
    try {
      const endpoint = '/v1/orders';
      const headers = this.generateHeaders(orderParams);

      const response = await axios.post(
        `${this.baseUrl}${endpoint}`,
        orderParams,
        { headers }
      );

      console.log('✅ 주문 성공:', {
        uuid: response.data.uuid,
        market: response.data.market,
        side: response.data.side,
        ord_type: response.data.ord_type,
        price: response.data.price,
        volume: response.data.volume
      });

      return response.data;
    } catch (error) {
      console.error('❌ 주문 실패:', error.response?.data || error.message);
      throw error;
    }
  }

  /**
   * 주문 조회
   * @param {string} uuid - 주문 UUID
   * @returns {Promise} - 주문 상세 정보
   */
  async getOrder(uuid) {
    try {
      const endpoint = '/v1/order';
      const params = { uuid };
      const headers = this.generateHeaders(params);

      const response = await axios.get(`${this.baseUrl}${endpoint}`, {
        params,
        headers
      });
      return response.data;
    } catch (error) {
      console.error('주문 조회 실패:', error.response?.data || error.message);
      throw error;
    }
  }

  /**
   * 주문 취소
   * @param {string} uuid - 주문 UUID
   * @returns {Promise} - 취소 결과
   */
  async cancelOrder(uuid) {
    try {
      const endpoint = '/v1/order';
      const params = { uuid };
      const headers = this.generateHeaders(params);

      const response = await axios.delete(`${this.baseUrl}${endpoint}`, {
        params,
        headers
      });

      console.log('✅ 주문 취소 성공:', uuid);
      return response.data;
    } catch (error) {
      console.error('❌ 주문 취소 실패:', error.response?.data || error.message);
      throw error;
    }
  }

  /**
   * 원화 마켓 목록 조회
   * @returns {Promise} - KRW 마켓 목록
   */
  async getKRWMarkets() {
    try {
      const response = await axios.get(`${this.baseUrl}/v1/market/all`);
      return response.data.filter(market => market.market.startsWith('KRW-'));
    } catch (error) {
      console.error('마켓 목록 조회 실패:', error.response?.data || error.message);
      throw error;
    }
  }
}

module.exports = BithumbAPI;
