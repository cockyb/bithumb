const BithumbAPI = require('./bithumb-api');

/**
 * 빗썸 API 이벤트 자동 거래 스크립트
 *
 * 이벤트 혜택:
 * 1. 연동 지원금 10만원 - API Key 발급 후 첫 거래 완료 시
 * 2. 거래 수수료 페이백 - API 거래 수수료 100% 환급 (누적 1,000억원까지)
 */
class AutoTrader {
  constructor() {
    this.api = new BithumbAPI();
    this.tradeHistory = [];
  }

  /**
   * 계좌 잔고 확인
   */
  async checkBalance() {
    console.log('\n💰 계좌 정보 조회 중...');
    const accounts = await this.api.getAccounts();

    console.log('\n현재 보유 자산:');
    accounts.forEach(account => {
      if (parseFloat(account.balance) > 0 || parseFloat(account.locked) > 0) {
        console.log(`  ${account.currency}: ${account.balance} (거래중: ${account.locked})`);
      }
    });

    // KRW 잔고 확인
    const krwAccount = accounts.find(acc => acc.currency === 'KRW');
    const availableKRW = krwAccount ? parseFloat(krwAccount.balance) : 0;

    console.log(`\n📊 거래 가능 원화: ${availableKRW.toLocaleString()}원\n`);
    return { accounts, availableKRW };
  }

  /**
   * 시장가 매수 (이벤트 참여용)
   * @param {string} market - 마켓 코드 (예: 'KRW-BTC')
   * @param {number} amount - 거래 금액 (원)
   */
  async marketBuy(market, amount) {
    try {
      console.log(`\n🔄 ${market} 시장가 매수 시작...`);
      console.log(`   거래 금액: ${amount.toLocaleString()}원`);

      // 1. 현재 시세 조회
      const ticker = await this.api.getTicker(market);
      console.log(`   현재 가격: ${parseFloat(ticker.trade_price).toLocaleString()}원`);

      // 2. 시장가 매수
      console.log('\n📈 매수 주문 중...');
      const buyOrder = await this.api.createOrder({
        market: market,
        side: 'bid',
        ord_type: 'price', // 시장가 매수
        price: amount.toString() // 매수 금액
      });

      // 매수 체결 대기 (최대 10초)
      console.log('   매수 체결 대기 중...');
      await this.waitForOrderComplete(buyOrder.uuid, 10);

      // 3. 체결된 수량 확인
      const completedBuyOrder = await this.api.getOrder(buyOrder.uuid);
      const executedVolume = parseFloat(completedBuyOrder.executed_volume);

      if (executedVolume === 0) {
        throw new Error('매수 주문이 체결되지 않았습니다');
      }

      console.log(`   ✅ 매수 완료: ${executedVolume} ${market.split('-')[1]}`);
      console.log(`   💰 보유 자산 증가!\n`);

      // 거래 기록 저장
      this.tradeHistory.push({
        timestamp: new Date().toISOString(),
        market: market,
        orderId: buyOrder.uuid,
        amount: amount,
        volume: executedVolume
      });

      return {
        success: true,
        buyOrder,
        executedVolume
      };

    } catch (error) {
      console.error('\n❌ 거래 실패:', error.message);
      throw error;
    }
  }

  /**
   * 주문 완료 대기 (폴링)
   * @param {string} uuid - 주문 UUID
   * @param {number} maxWaitSeconds - 최대 대기 시간 (초)
   */
  async waitForOrderComplete(uuid, maxWaitSeconds = 30) {
    const startTime = Date.now();
    const maxWaitMs = maxWaitSeconds * 1000;

    while (Date.now() - startTime < maxWaitMs) {
      const order = await this.api.getOrder(uuid);

      if (order.state === 'done') {
        return order;
      }

      // 1초 대기 후 재시도
      await new Promise(resolve => setTimeout(resolve, 1000));
    }

    throw new Error(`주문이 ${maxWaitSeconds}초 내에 체결되지 않았습니다`);
  }

  /**
   * 복수 매수 실행 (추가 거래용)
   * @param {string} market - 마켓 코드
   * @param {number} amount - 1회 거래 금액
   * @param {number} count - 거래 횟수
   * @param {number} interval - 거래 간격 (초)
   */
  async multipleBuys(market, amount, count, interval = 5) {
    console.log(`\n🚀 ${count}회 자동 매수 시작`);
    console.log(`   마켓: ${market}`);
    console.log(`   1회 금액: ${amount.toLocaleString()}원`);
    console.log(`   거래 간격: ${interval}초\n`);

    for (let i = 1; i <= count; i++) {
      console.log(`\n[${i}/${count}] 매수 실행`);

      try {
        await this.marketBuy(market, amount);

        // 마지막 거래가 아니면 대기
        if (i < count) {
          console.log(`⏱️  ${interval}초 대기 중...`);
          await new Promise(resolve => setTimeout(resolve, interval * 1000));
        }
      } catch (error) {
        console.error(`❌ ${i}번째 매수 실패:`, error.message);
        // 에러 발생 시 다음 거래 계속 진행
      }
    }

    console.log('\n✅ 모든 매수 완료!');
    this.printTradeHistory();
  }

  /**
   * 거래 내역 출력
   */
  printTradeHistory() {
    console.log('\n📊 거래 내역:');
    console.log('━'.repeat(60));
    this.tradeHistory.forEach((trade, index) => {
      console.log(`${index + 1}. ${trade.market} - ${new Date(trade.timestamp).toLocaleString()}`);
      console.log(`   금액: ${trade.amount.toLocaleString()}원`);
    });
    console.log('━'.repeat(60));
    console.log(`총 거래 횟수: ${this.tradeHistory.length}회\n`);
  }
}

// 메인 실행 함수
async function main() {
  const trader = new AutoTrader();

  try {
    // 1. 계좌 잔고 확인
    const { availableKRW } = await trader.checkBalance();

    // 2. 거래 설정
    const MARKET = 'KRW-BTC';        // 거래할 마켓 (BTC, ETH, XRP 등)
    const TRADE_AMOUNT = 5000;       // 1회 거래 금액 (최소 5,000원)
    const TRADE_COUNT = 1;           // 거래 횟수
    const TRADE_INTERVAL = 10;       // 거래 간격 (초)

    // 필요 금액 계산 (수수료 + 슬리피지 고려 약 2%)
    const REQUIRED_BALANCE = TRADE_AMOUNT * TRADE_COUNT * 1.02;

    if (availableKRW < REQUIRED_BALANCE) {
      console.error(`❌ 거래 가능 원화가 부족합니다`);
      console.error(`   필요 금액: ${Math.ceil(REQUIRED_BALANCE).toLocaleString()}원`);
      console.error(`   현재 잔고: ${availableKRW.toLocaleString()}원`);
      console.error(`   부족 금액: ${Math.ceil(REQUIRED_BALANCE - availableKRW).toLocaleString()}원`);
      return;
    }

    console.log('\n⚙️  거래 설정:');
    console.log(`   마켓: ${MARKET}`);
    console.log(`   1회 거래 금액: ${TRADE_AMOUNT.toLocaleString()}원`);
    console.log(`   거래 횟수: ${TRADE_COUNT}회`);
    console.log(`   거래 간격: ${TRADE_INTERVAL}초`);
    console.log('\n━'.repeat(60));

    // 3. 자동 매수 실행
    if (TRADE_COUNT === 1) {
      await trader.marketBuy(MARKET, TRADE_AMOUNT);
    } else {
      await trader.multipleBuys(MARKET, TRADE_AMOUNT, TRADE_COUNT, TRADE_INTERVAL);
    }

    // 4. 최종 잔고 확인
    await trader.checkBalance();

    console.log('\n✅ 이벤트 참여 완료!');
    console.log('\n📌 다음 단계:');
    console.log('   1. 빗썸 앱/웹에서 이벤트 신청 확인');
    console.log('   2. API 거래 내역 확인');
    console.log('   3. 혜택 지급일 확인 (API Key 발급일로부터 30일 후 금요일)');
    console.log('\n💡 보유 중인 코인은 빗썸 앱/웹에서 언제든지 매도 가능합니다.\n');

  } catch (error) {
    console.error('\n❌ 오류 발생:', error.message);
    process.exit(1);
  }
}

// 스크립트 실행
if (require.main === module) {
  main();
}

module.exports = AutoTrader;
