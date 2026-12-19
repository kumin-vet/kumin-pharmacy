const menuButtons = document.querySelectorAll('.nav-button');
const views = document.querySelectorAll('.view');
const pageTitle = document.querySelector('#pageTitle');
const config = window.APP_CONFIG;
const loginDialog = document.querySelector('#loginDialog');
const loginButton = document.querySelector('#loginButton');
const themeToggle = document.querySelector('#themeToggle');
const themeIcon = document.querySelector('#themeIcon');
const productSearch = document.querySelector('#productSearch');
const productRows = document.querySelector('#productRows');
const productTableWrap = document.querySelector('#productTableWrap');
const productMessage = document.querySelector('#productMessage');
const ledgerMonth = document.querySelector('#ledgerMonth');
const ledgerSummary = document.querySelector('#ledgerSummary');
let accessToken = '';
let products = [];
let saleItems = [];
let purchaseItems = [];
let suppliers = [];
let currentUser = null;
let currentProfile = null;
let tasks = [];
let selectedTask = null;
let taskComments = new Map(); // 업무별 댓글 목록(작성자·시간만): 말풍선 표시용
let calendarDate = new Date();
let teamMembers = [];
let activeSuggestionIndex = -1;
let analyticsSales = [];
let analyticsProfit = []; // 판매항목별 매출·원가 (이익 분석용, admin 전용)
let analyticsSaleItems = [];
let analyticsSource = 'all';
let analyticsRaw = { sales: [], items: [], profit: [], legacy: [] };
let analyticsRefreshError = '';
let analyticsRequestVersion = 0;
let selectedAnalyticsYear = '';
let selectedAnalyticsMonth = null; // null이면 최근 판매월, 0이면 연초부터 누계, 1~12는 해당 월
let selectedAnalyticsPeriodType = 'year';
let selectedAnalyticsPeriodIndex = null;
let analyticsWeather = [];
let analyticsForecast = null;
let analyticsForecastError = '';
let inventoryMovements = [];
let selectedLedgerMonth = '';
let legacySales = [];
let selectedLegacySalesMonth = '';
let salesHistoryRows = []; // 선택한 월의 판매항목(일자·상품·수량·금액)
let salesHistoryView = 'daily';
let dashboardNewsLoaded = false;

const saleProductSearch = document.querySelector('#saleProductSearch');
const saleProductMicButton = document.querySelector('#saleProductMicButton');
const saleProductValue = document.querySelector('#saleProduct');
const saleProductSuggestions = document.querySelector('#saleProductSuggestions');
const saleProductHint = document.querySelector('#saleProductHint');
const saleUnitCostInput = document.querySelector('#saleUnitCost');
const saleUnitCostEditButton = document.querySelector('#saleUnitCostEdit');
let editingCostProductId = null;
let saleUnitCostState = { editing: false, baseCost: null, baseStatus: '', overrideCost: null, productCode: '' };
const recentProductStorageKey = 'pharmacy-recent-products';
const saleDate = document.querySelector('#saleDate');
const salePetSearch = document.querySelector('#salePetSearch');
const salePetSuggestions = document.querySelector('#salePetSuggestions');
let activeSalePetSuggestionIndex = -1;
const salePetId = document.querySelector('#salePetId');
const salesHistorySection = document.querySelector('#salesHistorySection');
const petPurchaseRows = document.querySelector('#petPurchaseRows');
const petPurchaseEmpty = document.querySelector('#petPurchaseEmpty');
let salePetDirectory = new Map(); // label(이름(보호자)) -> pet_id, 판매 등록 시 반려동물 연결용
const saleNextDue = document.querySelector('#saleNextDue');
const saleAdPanel = document.querySelector('#saleAd');
const saleAd = { source: 'none', region: '', confidence: 'unknown' }; // 판매 한 건의 광고 유입 정보(선택)
const msgCandidatesPanel = document.querySelector('#msgCandidates');
const msgCandidatesList = document.querySelector('#msgCandidatesList');
const msgCandidatesEmpty = document.querySelector('#msgCandidatesEmpty');
const msgCandidatesNote = document.querySelector('#msgCandidatesNote');
const msgCandidatesFailedNote = document.querySelector('#msgCandidatesFailedNote');
let msgCandidate = null; // 알림 후보에서 열었을 때만: 보낸 기록을 후보와 같은 건으로 남기려고 종류·상품·예정일을 들고 있는다
let msgCandidatesFailed = false;
const saleConsent = document.querySelector('#saleConsent');
const saleConsentCheck = document.querySelector('#saleConsentCheck');
const saleConsentStatus = document.querySelector('#saleConsentStatus');
let saleRules = new Map(); // 상품 번호 -> 알림 규칙(관리자만 불러온다)
let saleRulesLoaded = false;
let saleRulesLoading = false;
let saleRulesTried = false;
const saleDue = new Map(); // "반려동물:상품" -> { mode: 'manual' | 'none', dueOn } (정하지 않으면 자동 계산)
const saleDueNotes = new Map();
const saleDueOpenCustom = new Set();
const saleDueBusy = new Set();
let saleConsentRequest = 0;
let saleConsentOwner = null;
let saleConsentPref = null;
let saleConsentSaving = false;

async function loadSalePetOptions() {
  try {
    const rows = await apiAll('pets?select=id,name,owner:owners(name)');
    const labelCount = new Map();
    rows.forEach((pet) => { const base = `${pet.name} (${pet.owner?.name || '보호자미상'})`; labelCount.set(base, (labelCount.get(base) || 0) + 1); });
    salePetDirectory = new Map();
    rows.forEach((pet) => {
      const base = `${pet.name} (${pet.owner?.name || '보호자미상'})`;
      const label = labelCount.get(base) > 1 ? `${base} #${pet.id}` : base;
      salePetDirectory.set(label, pet.id);
    });
  } catch {
    // 자동완성 실패해도 판매 등록 자체는 계속 가능해야 함
  }
}

// 판매 대상 반려동물이 바뀌면 문자 동의 칸과 손님 칸을 맞춘다(구매 이력은 아래 반려동물 상세에 나온다)
function syncSalePetTarget() {
  updateSaleConsent();
  const label = salePetSearch.value.trim();
  const petId = label ? salePetDirectory.get(label) : null;
  salePetId.value = petId ? String(petId) : '';
  refreshSaleCustomerVisibility();
}
const purchaseSupplier = document.querySelector('#purchaseSupplier');
const purchaseDate = document.querySelector('#purchaseDate');
const purchaseProductSearch = document.querySelector('#purchaseProductSearch');
const purchaseProductValue = document.querySelector('#purchaseProductValue');
const purchaseProductSuggestions = document.querySelector('#purchaseProductSuggestions');
const purchaseProductHint = document.querySelector('#purchaseProductHint');
const purchaseQuantity = document.querySelector('#purchaseQuantity');
const purchaseUnitCost = document.querySelector('#purchaseUnitCost');
const purchaseLotNo = document.querySelector('#purchaseLotNo');
const purchaseExpiryDate = document.querySelector('#purchaseExpiryDate');
const costLookupSearch = document.querySelector('#costLookupSearch');
const costLookupMicButton = document.querySelector('#costLookupMicButton');
const costLookupMessage = document.querySelector('#costLookupMessage');
const costLookupTableWrap = document.querySelector('#costLookupTableWrap');
const costLookupRows = document.querySelector('#costLookupRows');

const petSearchInput = document.querySelector('#petSearchInput');
const petMicButton = document.querySelector('#petMicButton');
const petSearchButton = document.querySelector('#petSearchButton');
const petSearchMessage = document.querySelector('#petSearchMessage');
const petSearchHint = document.querySelector('#petSearchHint');
const petCandidatesWrap = document.querySelector('#petCandidatesWrap');
const petCandidateRows = document.querySelector('#petCandidateRows');
const petShowAllButton = document.querySelector('#petShowAllButton');
const petAllListWrap = document.querySelector('#petAllListWrap');
const petAllListMessage = document.querySelector('#petAllListMessage');
const petAllListTableWrap = document.querySelector('#petAllListTableWrap');
const petAllListRows = document.querySelector('#petAllListRows');
const petDetailPanel = document.querySelector('#petDetailPanel');
const petDetailName = document.querySelector('#petDetailName');
const petDetailInfo = document.querySelector('#petDetailInfo');
const petTimeline = document.querySelector('#petTimeline');
const petTimelineEmpty = document.querySelector('#petTimelineEmpty');
const petSpeciesLabel = { dog: '강아지', cat: '고양이', unknown: '미상' };
const petSexLabel = { male: '수컷', female: '암컷', unknown: '미상' };
// 판매와 진료기록을 한 번에 저장하는 칸(반려동물을 연 판매 구역에만 보인다)
const saleVisitBox = document.querySelector('#saleVisitBox');
const saleVisitRecord = document.querySelector('#saleVisitRecord');
const saleVisitDetail = document.querySelector('#saleVisitDetail');
const saleVisitRetry = document.querySelector('#saleVisitRetry');
let saleVisitManual = false; // 직원이 진료기록을 직접 고쳐 쓰면 자동 채우기를 멈춘다
let saleVisitPetId = null; // 진료기록 칸이 어느 반려동물용인지(아이가 바뀌면 비운다)
let saleVisitRetryDate = null; // 진료기록만 실패했을 때 다시 저장할 날짜
const petVisitRecordOptions = document.querySelector('#petVisitRecordOptions');
const petVisitDetailOptions = document.querySelector('#petVisitDetailOptions');
const newPetToggle = document.querySelector('#newPetToggle');
const newPetDialog = document.querySelector('#newPetDialog');
const newPetForm = document.querySelector('#newPetForm');
const newPetFormMessage = document.querySelector('#newPetFormMessage');
const salePetNewButton = document.querySelector('#salePetNewButton');
let selectedPetId = null;
let petDetailRequestVersion = 0;

// 많이 쓰인 진료기록/상세 문구를 빈도순으로 datalist에 채워 자동완성으로 재사용할 수 있게 함
async function loadPetVisitSuggestions() {
  try {
    const response = await apiAll('pet_visits?select=record,detail');
    const rank = (rows, field) => {
      const counts = new Map();
      rows.forEach((row) => {
        const value = row[field]?.trim();
        if (value) counts.set(value, (counts.get(value) || 0) + 1);
      });
      return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([value]) => value).slice(0, 300);
    };
    petVisitRecordOptions.replaceChildren(...rank(response, 'record').map((value) => new Option(value)));
    petVisitDetailOptions.replaceChildren(...rank(response, 'detail').map((value) => new Option(value)));
  } catch {
    // 자동완성은 부가 기능이라 실패해도 등록 자체는 계속 가능해야 함
  }
}

const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
let saleProductRecognition = null;
if (SpeechRecognitionCtor) {
  saleProductRecognition = new SpeechRecognitionCtor();
  saleProductRecognition.lang = 'ko-KR';
  saleProductRecognition.interimResults = false;
  saleProductRecognition.maxAlternatives = 1;
  saleProductRecognition.addEventListener('result', (event) => {
    const text = event.results[0][0].transcript.trim();
    saleProductSearch.value = text;
    saleProductValue.value = '';
    renderProductSuggestions(text);
  });
  saleProductRecognition.addEventListener('end', () => saleProductMicButton.classList.remove('listening'));
  saleProductRecognition.addEventListener('error', (event) => {
    saleProductMicButton.classList.remove('listening');
    saleProductHint.textContent = event.error === 'not-allowed' ? '마이크 사용을 허용해 주세요.' : '음성 인식에 실패했습니다. 다시 누르거나 직접 입력해 주세요.';
  });
} else {
  saleProductMicButton.title = '이 브라우저는 음성 인식을 지원하지 않습니다. 직접 입력해 주세요.';
}

let petRecognition = null;
if (SpeechRecognitionCtor) {
  petRecognition = new SpeechRecognitionCtor();
  petRecognition.lang = 'ko-KR';
  petRecognition.interimResults = false;
  petRecognition.maxAlternatives = 1;
  petRecognition.addEventListener('result', (event) => {
    const text = event.results[0][0].transcript.trim();
    petSearchInput.value = text;
    searchPets(text);
  });
  petRecognition.addEventListener('end', () => petMicButton.classList.remove('listening'));
  petRecognition.addEventListener('error', (event) => {
    petMicButton.classList.remove('listening');
    petSearchMessage.textContent = event.error === 'not-allowed' ? '마이크 권한을 허용해 주세요.' : '음성 인식에 실패했습니다. 다시 시도하거나 직접 입력해 주세요.';
  });
} else {
  petMicButton.title = '이 브라우저는 음성 인식을 지원하지 않습니다. 직접 입력해 주세요.';
}

let costLookupRecognition = null;
if (SpeechRecognitionCtor) {
  costLookupRecognition = new SpeechRecognitionCtor();
  costLookupRecognition.lang = 'ko-KR';
  costLookupRecognition.interimResults = false;
  costLookupRecognition.maxAlternatives = 1;
  costLookupRecognition.addEventListener('result', (event) => {
    const text = event.results[0][0].transcript.trim();
    costLookupSearch.value = text;
    renderCostLookup(text);
  });
  costLookupRecognition.addEventListener('end', () => costLookupMicButton.classList.remove('listening'));
  costLookupRecognition.addEventListener('error', (event) => {
    costLookupMicButton.classList.remove('listening');
    costLookupMessage.textContent = event.error === 'not-allowed' ? '마이크 권한을 허용해 주세요.' : '음성 인식에 실패했습니다. 다시 시도하거나 직접 입력해 주세요.';
  });
} else {
  costLookupMicButton.title = '이 브라우저는 음성 인식을 지원하지 않습니다. 직접 입력해 주세요.';
}

function getSeasonalitySettings() {
  try {
    const saved = JSON.parse(localStorage.getItem('pharmacy-seasonality-settings') || '{}');
    return {
      threshold: Number(saved.threshold) || 30,
      leadDays: Number(saved.leadDays) || 5
    };
  } catch {
    return { threshold: 30, leadDays: 5 };
  }
}

function dateKey(value) {
  return value.toISOString().slice(0, 10);
}

function addDays(value, days) {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return dateKey(date);
}

function sameDayPreviousYear(value) {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCFullYear(date.getUTCFullYear() - 1);
  return dateKey(date);
}

function formatDate(value) {
  const [, month, day] = value.split('-');
  return `${Number(month)}월 ${Number(day)}일`;
}

function getLocalDate() {
  const now = new Date();
  const timezoneOffset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - timezoneOffset).toISOString().slice(0, 10);
}

// 로그인 확인용 토큰은 약 1시간 뒤 만료된다. 만료되면 저장해 둔 갱신 토큰으로 새로 받고, 받은 새 갱신 토큰을 다시 저장한다.
let refreshingToken = null;
function refreshAccessToken() {
  if (refreshingToken) return refreshingToken;
  refreshingToken = (async () => {
    let saved;
    try { saved = JSON.parse(localStorage.getItem(SESSION_STORAGE_KEY) || sessionStorage.getItem(SESSION_STORAGE_KEY) || 'null'); } catch { saved = null; }
    if (!saved?.refresh_token || !hasConfig()) return false;
    try {
      const auth = await fetch(`${config.supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: { apikey: config.supabasePublishableKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: saved.refresh_token })
      });
      if (!auth.ok) return false;
      const session = await auth.json();
      if (!session?.access_token) return false;
      accessToken = session.access_token;
      saveSession(session);
      return true;
    } catch { return false; }
  })().finally(() => { refreshingToken = null; });
  return refreshingToken;
}

async function api(path, options = {}) {
  const send = () => fetch(`${config.supabaseUrl}/rest/v1/${path}`, {
    ...options,
    headers: { apikey: config.supabasePublishableKey, Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json', ...(options.headers || {}) }
  });
  const response = await send();
  // 로그인 확인이 만료돼 거절되면 토큰을 새로 받아 한 번만 다시 보낸다.
  if (response.status === 401 && accessToken && await refreshAccessToken()) return send();
  return response;
}

// 서버가 한 번에 주는 행 수(보통 1000)를 넘는 데이터도 빠짐없이 받기 위해 나눠서 불러옴
async function apiAll(path) {
  const pageSize = 1000;
  const rows = [];
  for (let start = 0; ; start += pageSize) {
    const response = await api(path, { headers: { Range: `${start}-${start + pageSize - 1}`, 'Range-Unit': 'items' } });
    if (!response.ok) throw new Error('데이터를 불러오지 못했습니다.');
    const page = await response.json();
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

// apiAll 결과를 기존 fetch 응답처럼 쓸 수 있게 감싸는 함수
async function apiAllResponse(path) {
  try {
    const rows = await apiAll(path);
    return { ok: true, json: async () => rows };
  } catch (error) {
    return { ok: false, json: async () => [] };
  }
}

function addDays(dateText, days) {
  const date = new Date(`${dateText}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

menuButtons.forEach((button) => {
  button.addEventListener('click', () => {
    const viewId = button.dataset.view;
    menuButtons.forEach((item) => item.classList.toggle('active', item === button));
    views.forEach((view) => view.classList.toggle('active', view.id === viewId));
    pageTitle.textContent = button.textContent;
    window.location.hash = viewId;
  });
});

// ---------- 사이트 구조: 실제 업무의 입력 → 기록 → 조회 흐름 ----------
const siteFlowNodes = {
  sale: { label: '판매 등록', subtitle: '상품 · 수량 · 판매가 입력', view: 'pets', note: '상품을 목록에 담고 판매 등록을 눌러야 저장됩니다. 반려동물은 선택 항목입니다.', effects: ['등록이 완료되면 판매 내역과 대시보드가 갱신됩니다.', '구매 이력을 남기려면 판매 목록에 담기 전에 반려동물을 선택하세요.'] },
  saleRecord: { label: '판매 기록 저장', subtitle: '판매일 · 결제수단 · 판매 품목', note: '판매 한 건과 그 안에 담긴 상품별 수량·금액을 함께 기록합니다.', effects: ['목록에 담기만 한 상품은 아직 판매 기록이 아닙니다.', '재고를 관리하는 상품은 판매 수량만큼 재고가 줄어듭니다.'] },
  history: { label: '월별 판매 내역', subtitle: '일자별 · 품목별 확인', view: 'sales', note: '판매 기록 화면 아래쪽에서 선택한 월의 신규 판매와 엑셀 과거 판매를 함께 확인합니다. 엑셀 자료는 기존 권한에 따라 관리자에게 표시됩니다.', effects: ['방금 등록한 판매일이 속한 월을 선택하세요.', '일자별은 날짜를 눌러 상세 품목을 보고, 품목별은 상품별 합계를 봅니다.'] },
  pets: { label: '반려동물 구매 이력', subtitle: '반려동물을 선택한 판매만', view: 'pets', note: '판매 시 선택한 반려동물의 상세 화면에서 구매한 상품·수량·금액을 확인합니다.', effects: ['반려동물을 선택하지 않은 판매는 구매 이력에 나타나지 않습니다.', '잘못 담았다면 목록에서 빼고 반려동물을 선택해 다시 담으세요.', '과거 매출 자료에는 반려동물 연결 정보가 없습니다.'] },
  dashboard: { label: '대시보드', subtitle: '매출 · 판매 건수 · 수익', view: 'dashboard', note: '판매 기록을 바탕으로 매출과 판매 건수를 요약합니다. 수익과 마진율은 관리자에게 표시합니다.', effects: ['카드에 표시된 기준일·기준월을 함께 확인하세요.', '원가 자료가 충분하지 않으면 수익·마진율을 실제 이익으로 단정하지 마세요.'] },
  analytics: { label: '수익성 분석', subtitle: '매출 · 원가 비교 · 저장 후 자동 갱신', view: 'analytics', admin: true, note: '판매 금액에서 기록된 원가를 빼서 매출총이익과 마진율을 계산합니다.', effects: ['입고·원가 기록이 충분해야 수익을 올바르게 판단할 수 있습니다.', '판매·입고를 등록하면 분석 자료도 자동으로 갱신됩니다. 조회 실패 안내가 나오면 새로고침해 확인하세요.'] },
  purchase: { label: '입고 등록', subtitle: '거래처 · 상품 · 수량 · 단가', view: 'purchases', admin: true, note: '실제로 받은 상품의 수량과 단가를 확인하고 입고 등록을 누릅니다.', effects: ['매입단가를 조회하는 것만으로 입고가 등록되지는 않습니다.', '로트번호와 유효기간은 필요할 때 추가하는 선택 항목입니다.'] },
  purchaseRecord: { label: '입고 · 원가 기록 저장', subtitle: '받은 수량과 실제 매입 단가', admin: true, note: '입고한 수량과 단가를 저장하고 원가 계산에 반영합니다.', effects: ['입고한 상품은 재고 관리 대상으로 전환되며 입고 수량이 반영됩니다.', '과거 참고 단가와 실제 입고 기록은 서로 다릅니다.'] },
  cost: { label: '매입단가 조회', subtitle: '최근 단가 · 공항가격 확인', view: 'purchases', admin: true, note: '상품 검색으로 매입단가와 판매가 참고용 공항가격을 확인합니다.', effects: ['입고를 등록하면 기준 매입단가가 갱신됩니다.', '공항가격은 판매가 제안에 쓰는 참고값이며 실제 판매가는 고칠 수 있습니다.'] },
  stock: { label: '상품 재고', subtitle: '상품 선택 시 현재 수량 확인', view: 'sales', note: '판매 상품을 선택할 때 현재 재고를 확인할 수 있습니다.', effects: ['재고 관리 대상으로 설정된 상품의 수량을 확인하세요.', '월별 재고 수불부는 현재 화면에서 숨겨져 있습니다.'] },
  task: { label: '업무 · 예약 등록', subtitle: '제목 · 날짜 · 담당자 선택', view: 'tasks', admin: true, note: '관리자가 날짜와 담당자를 정해 업무를 만듭니다. 예약은 시간도 입력합니다.', effects: ['오늘 날짜의 업무·예약은 대시보드 오늘 일정에도 표시됩니다.', '업무 등록은 공유 업무 화면에서 진행합니다.'] },
  taskRecord: { label: '공유 업무 기록', subtitle: '업무 · 담당자 · 상태 · 댓글', note: '같은 업무 기록을 달력과 오늘 일정에서 함께 확인합니다.', effects: ['날짜를 누르면 그날 업무 목록에서 원하는 업무를 선택할 수 있습니다.', '상태 변경은 관리자 또는 담당자에게 허용된 범위에서 처리합니다.'] },
  calendar: { label: '업무 달력 · 상세', subtitle: '업무 선택 · 상태 변경 · 댓글', view: 'tasks', note: '날짜별 업무를 보고 상세 목록에서 제목 전체와 현재 상태를 확인합니다.', effects: ['같은 날 여러 업무가 있으면 각각 선택해 확인할 수 있습니다.', '상태 저장과 댓글 등록은 별도의 버튼입니다.'] },
  schedule: { label: '대시보드 오늘 일정', subtitle: '오늘 · 내일 · 이번주 확인', view: 'dashboard', note: '조회 범위에 해당하는 업무와 예약을 시간순으로 확인합니다.', effects: ['날짜나 시간을 바꾸면 해당 조회 범위에서 확인하세요.', '다른 사용자가 바꾼 내용은 새로고침 후 확인하세요.'] },
  legacy: { label: '가져온 과거 매출', subtitle: '이전 업무 자료 · 조회용', admin: true, note: '이전에 가져온 과거 매출 자료입니다. 새 판매는 고객·진료·판매 화면에서 등록합니다.', effects: ['과거 자료를 조회해도 새로운 판매가 생성되지는 않습니다.', '과거 자료에는 현재 반려동물 구매 이력 연결이 없습니다.'] },
  legacyRecord: { label: '과거 판매 자료', subtitle: '일자 · 상품 · 수량 · 금액', admin: true, note: '현재 판매 기록과 구분해서 보관된 과거 자료입니다.', effects: ['매출 분석의 월·상품 검색과 비교, 판매 기록 화면의 판매 기록 조회에 사용합니다.', '대시보드 최근 30일 그래프는 같은 날짜의 신규 판매가 없으면 과거 매출을 참고합니다. 두 자료를 같은 날짜에 더하지 않습니다.'] },
  legacyView: { label: '매출 분석', subtitle: '월별 · 상품별 · 전년 비교', view: 'legacySales', admin: true, note: '가져온 과거 매출의 일별 추이·상품별·요일별·마진율·기간 비교를 확인합니다.', effects: ['최근 3개월과 전년 동기에도 상품 검색이 적용됩니다.', '새로 등록한 판매는 판매 기록 화면의 판매 기록 조회에서 확인하세요.'] },
  forecast: { label: '날씨 · 인구 예측', subtitle: '향후 14일의 참고 전망', view: 'legacySales', admin: true, note: '과거 매출과 날씨·생활인구 자료를 이용해 향후 매출을 추정합니다.', effects: ['예측은 오늘 기준 전체 상품 전망이며 조회 월·상품 검색은 적용되지 않습니다.', '예측값은 실제 매출이나 확정 예약 금액이 아닙니다.'] },
  trend: { label: '최근 30일 매출 그래프', subtitle: '신규 판매 우선 · 과거 자료 참고', view: 'dashboard', admin: true, note: '날짜별 신규 판매가 있으면 그 금액을 사용하고, 없으면 그날의 과거 매출 자료를 참고합니다.', effects: ['과거 매출은 다른 화면과 완전히 분리된 자료가 아닙니다.', '대시보드 요약 카드와 최근 30일 그래프는 집계 기준이 다를 수 있습니다.'] },
};
const siteFlowRoutes = [
  { id: 'sale', label: '판매', question: '판매를 등록하면 어디에 보이나요?', summary: '판매 등록을 완료하면 판매 내역·대시보드에 반영됩니다. 반려동물을 골랐다면 구매 이력도 연결됩니다.', stages: [['sale'], ['saleRecord'], ['history', 'pets', 'dashboard', 'analytics']], arrows: ['등록 완료', '기록을 함께 조회'], caution: '반려동물 구매 이력은 판매할 때 반려동물을 선택한 경우에만 연결됩니다.' },
  { id: 'purchase', label: '입고 · 재고', question: '입고한 상품과 매입 단가는 어디로 이어지나요?', summary: '입고를 등록하면 수량·원가를 기록하고, 재고 확인·매입단가 조회·수익 계산에 사용합니다.', stages: [['purchase'], ['purchaseRecord'], ['stock', 'cost', 'analytics']], arrows: ['실제 입고 저장', '수량과 원가 반영'], caution: '참고 단가를 조회하는 것과 실제 입고를 등록하는 것은 다릅니다.' },
  { id: 'tasks', label: '공유 업무', question: '등록한 업무를 직원과 어떻게 함께 보나요?', summary: '관리자가 만든 업무를 달력과 대시보드 일정에서 함께 확인하고, 상세 화면에서 상태와 댓글을 남깁니다.', stages: [['task'], ['taskRecord'], ['calendar', 'schedule']], arrows: ['담당자와 날짜 저장', '같은 업무 함께 보기'], caution: '같은 날의 업무는 날짜를 누른 뒤 목록에서 각각 선택하세요.' },
  { id: 'legacy', label: '과거 매출', question: '과거 자료와 새 판매는 어떻게 구분되나요?', summary: '과거 자료는 매출관리·예측에 사용하며, 대시보드 최근 30일 그래프에서도 날짜별 보충 자료로 참고합니다.', stages: [['legacy'], ['legacyRecord'], ['legacyView', 'forecast', 'trend']], arrows: ['가져온 자료 보관', '조회와 비교에 사용'], caution: '새 판매는 고객·진료·판매 화면에서 등록합니다. 과거 자료 조회로 새 판매나 반려동물 구매 이력이 만들어지지 않습니다.' },
];
let selectedSiteFlow = 'sale';

function renderSiteFlowGraph() {
  const container = document.querySelector('#siteFlowGraph');
  const route = siteFlowRoutes.find((item) => item.id === selectedSiteFlow) || siteFlowRoutes[0];
  container.replaceChildren();
  const picker = document.createElement('div');
  picker.className = 'flow-route-picker';
  picker.setAttribute('role', 'group');
  picker.setAttribute('aria-label', '연결 흐름 선택');
  siteFlowRoutes.forEach((item) => {
    const button = document.createElement('button');
    button.type = 'button'; button.dataset.flow = item.id;
    button.textContent = item.label;
    button.setAttribute('aria-pressed', String(item.id === route.id));
    button.addEventListener('click', () => {
      selectedSiteFlow = item.id;
      renderSiteFlowGraph();
      container.querySelector(`[data-flow="${item.id}"]`).focus({ preventScroll: true });
    });
    picker.append(button);
  });
  const introduction = document.createElement('div'); introduction.className = 'flow-introduction';
  const heading = document.createElement('h3'); heading.textContent = route.question;
  const summary = document.createElement('p'); summary.textContent = route.summary;
  introduction.append(heading, summary);
  const diagram = document.createElement('div'); diagram.className = 'flow-diagram'; diagram.setAttribute('role', 'group'); diagram.setAttribute('aria-label', route.question);
  const detail = document.createElement('section'); detail.id = 'flowNodeDetail'; detail.className = 'flow-node-detail';
  detail.setAttribute('aria-live', 'polite'); detail.setAttribute('aria-atomic', 'true');
  const selectNode = (id, reveal = false) => {
    const node = siteFlowNodes[id];
    diagram.querySelectorAll('button[data-node]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.node === id)));
    detail.replaceChildren();
    const title = document.createElement('h4'); title.textContent = node.label;
    const note = document.createElement('p'); note.textContent = node.note;
    const list = document.createElement('ul');
    node.effects.forEach((text) => { const li = document.createElement('li'); li.textContent = text; list.append(li); });
    detail.append(title, note, list);
    if (node.view) {
      const nav = document.querySelector(`.sidebar .nav-button[data-view="${node.view}"]`);
      if (nav && !nav.hidden) {
        const go = document.createElement('button'); go.type = 'button'; go.className = 'login-button'; go.textContent = `${nav.textContent.trim()} 화면 열기`;
        go.addEventListener('click', () => {
          nav.click();
          if (id === 'forecast') document.querySelector('#legacySalesViewTabs [data-view="weather"]').click();
          const destination = document.querySelector(id === 'history' ? '#salesHistoryTitle' : '#pageTitle');
          destination.tabIndex = -1;
          destination.focus({ preventScroll: true });
          if (id === 'history') destination.scrollIntoView({ block: 'start' });
          else window.scrollTo({ top: 0 });
        });
        detail.append(go);
      }
    }
    if (reveal && matchMedia('(max-width: 1100px)').matches) {
      detail.tabIndex = -1;
      detail.focus({ preventScroll: true });
      detail.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
  };
  route.stages.forEach((ids, index) => {
    if (index > 0) {
      const arrow = document.createElement('div'); arrow.className = 'flow-connector';
      const icon = document.createElement('span'); icon.className = 'flow-direction'; icon.textContent = '→'; icon.setAttribute('aria-hidden', 'true');
      const text = document.createElement('span'); text.textContent = route.arrows[index - 1]; arrow.append(icon, text); diagram.append(arrow);
    }
    const stage = document.createElement('section'); stage.className = 'flow-stage';
    const stageHeading = document.createElement('h4'); stageHeading.className = 'flow-stage-heading'; stageHeading.textContent = `${index + 1}. ${['어디서 입력하나요', '무엇이 기록되나요', '어디에서 확인하나요'][index]}`; stage.append(stageHeading);
    ids.forEach((id) => {
      const node = siteFlowNodes[id];
      const button = document.createElement('button'); button.type = 'button'; button.className = 'flow-card'; button.dataset.node = id; button.setAttribute('aria-controls', 'flowNodeDetail');
      const title = document.createElement('strong'); title.textContent = node.label;
      const subtitle = document.createElement('span'); subtitle.textContent = node.subtitle;
      const badge = document.createElement('small'); badge.textContent = node.admin ? '관리자 전용' : '공통 업무';
      button.append(title, subtitle, badge); button.addEventListener('click', () => selectNode(id, true)); stage.append(button);
    });
    diagram.append(stage);
  });
  const caution = document.createElement('p'); caution.className = 'flow-caution'; caution.textContent = route.caution;
  const hint = document.createElement('p'); hint.className = 'flow-help'; hint.textContent = '상자를 누르면 아래에서 연결 조건과 확인 방법을 볼 수 있습니다.';
  container.append(picker, introduction, diagram, caution, hint, detail);
  selectNode(route.stages[0][0]);
}

function renderSiteStructure() {
  renderSiteFlowGraph();
}

document.querySelectorAll('[data-go]').forEach((button) => {
  button.addEventListener('click', () => document.querySelector(`[data-view="${button.dataset.go}"]`)?.click());
});

function hasConfig() {
  return config && config.supabaseUrl?.startsWith('https://') && config.supabasePublishableKey;
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const darkMode = theme === 'dark';
  themeIcon.textContent = darkMode ? '☀️' : '🌙';
  const label = darkMode ? '라이트 모드로 전환' : '다크 모드로 전환';
  themeToggle.setAttribute('aria-label', label);
  themeToggle.title = label;
  localStorage.setItem('pharmacy-theme', theme);
}

const savedTheme = localStorage.getItem('pharmacy-theme');
applyTheme(savedTheme || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
themeToggle.addEventListener('click', () => applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));

function renderProducts(keyword = '') {
  if (!selectedLedgerMonth) return;
  const monthStart = `${selectedLedgerMonth}-01`;
  const [year, month] = selectedLedgerMonth.split('-').map(Number);
  const nextMonth = `${year + (month === 12 ? 1 : 0)}-${String(month === 12 ? 1 : month + 1).padStart(2, '0')}-01`;
  const movementsByProduct = new Map();
  inventoryMovements.forEach((movement) => {
    const date = movement.moved_at.slice(0, 10);
    const totals = movementsByProduct.get(movement.product_id) || { opening: 0, received: 0, issued: 0 };
    const quantity = Number(movement.quantity);
    if (date < monthStart) totals.opening += quantity;
    else if (date < nextMonth) {
      if (quantity > 0) totals.received += quantity;
      else totals.issued += Math.abs(quantity);
    }
    movementsByProduct.set(movement.product_id, totals);
  });
  const filtered = products.filter((product) => product.track_stock && matchesProduct(product, keyword));
  const overall = { opening: 0, received: 0, issued: 0, ending: 0 };
  productRows.replaceChildren(...filtered.map((product) => {
    const totals = movementsByProduct.get(product.id) || { opening: 0, received: 0, issued: 0 };
    const ending = totals.opening + totals.received - totals.issued;
    overall.opening += totals.opening;
    overall.received += totals.received;
    overall.issued += totals.issued;
    overall.ending += ending;
    const row = document.createElement('tr');
    const values = [
      product.code,
      product.name,
      getProductCost(product)?.purchase_price === undefined ? '—' : `${Number(getProductCost(product).purchase_price).toLocaleString('ko-KR')}원`,
      totals.opening.toLocaleString('ko-KR'),
      totals.received.toLocaleString('ko-KR'),
      totals.issued.toLocaleString('ko-KR'),
      ending.toLocaleString('ko-KR')
    ];
    values.forEach((value) => { const cell = document.createElement('td'); cell.textContent = value; row.append(cell); });
    return row;
  }));
  ledgerSummary.textContent = `${selectedLedgerMonth} · 기초 ${overall.opening.toLocaleString('ko-KR')}개 · 입고 ${overall.received.toLocaleString('ko-KR')}개 · 출고 ${overall.issued.toLocaleString('ko-KR')}개 · 재고 ${overall.ending.toLocaleString('ko-KR')}개`;
  ledgerSummary.hidden = false;
}

function prepareInventoryLedger() {
  const months = [...new Set(inventoryMovements.map((movement) => movement.moved_at.slice(0, 7)))].sort().reverse();
  selectedLedgerMonth = months.includes(selectedLedgerMonth) ? selectedLedgerMonth : months[0] || getLocalDate().slice(0, 7);
  ledgerMonth.replaceChildren(...months.map((month) => new Option(`${month.slice(0, 4)}년 ${Number(month.slice(5, 7))}월`, month, false, month === selectedLedgerMonth)));
  ledgerMonth.disabled = months.length === 0;
  renderProducts(productSearch.value);
}

function parseUnitCostValue(raw) {
  const cleaned = String(raw ?? '').replace(/[,\s원]/g, '');
  if (!cleaned) return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value < 0 || value > 100000000) return null;
  return Math.round(value * 100) / 100;
}

async function saveProductUnitCost(productId, unitCost) {
  const headers = { apikey: config.supabasePublishableKey, Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' };
  const rpcResponse = await fetch(`${config.supabaseUrl}/rest/v1/rpc/rpc_update_product_cost`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ p_product_id: productId, p_unit_cost: unitCost })
  });
  let savedCost = unitCost;
  if (rpcResponse.ok) {
    const body = await rpcResponse.json().catch(() => unitCost);
    if (body != null && Number.isFinite(Number(body))) savedCost = Number(body);
  } else if (rpcResponse.status === 404) {
    const fallback = await fetch(`${config.supabaseUrl}/rest/v1/product_costs?on_conflict=product_id`, {
      method: 'POST',
      headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ product_id: productId, purchase_price: unitCost, updated_at: new Date().toISOString() })
    });
    if (!fallback.ok) throw new Error('매입단가를 저장하지 못했습니다. 관리자 로그인 상태를 확인해 주세요.');
  } else {
    throw new Error([401, 403].includes(rpcResponse.status) ? '원가 수정은 관리자 계정으로만 할 수 있습니다.' : '매입단가를 저장하지 못했습니다. 숫자를 확인해 주세요.');
  }
  const target = products.find((item) => item.id === productId);
  if (target) {
    const prev = getProductCost(target) || {};
    target.product_costs = { ...prev, purchase_price: savedCost, updated_at: new Date().toISOString() };
  }
  return savedCost;
}

function renderCostLookup(keyword = '', statusNote = '') {
  const query = keyword.trim();
  if (!query) {
    editingCostProductId = null;
    costLookupTableWrap.hidden = true;
    costLookupMessage.hidden = false;
    costLookupMessage.textContent = statusNote || '상품명이나 초성을 입력하거나 마이크를 눌러 말하면 매입단가를 보여드립니다.';
    return;
  }
  const matched = products.filter((product) => matchesProduct(product, query)).slice(0, 30);
  if (!matched.length) {
    editingCostProductId = null;
    costLookupTableWrap.hidden = true;
    costLookupMessage.hidden = false;
    costLookupMessage.textContent = '일치하는 상품이 없습니다. 상품명이나 초성을 다시 입력해 주세요.';
    return;
  }
  costLookupMessage.hidden = !statusNote;
  if (statusNote) costLookupMessage.textContent = statusNote;
  costLookupTableWrap.hidden = false;
  costLookupRows.replaceChildren(...matched.map((product) => {
    const cost = getProductCost(product);
    const supplierName = cost?.supplier_name_raw || suppliers.find((supplier) => supplier.id === product.supplier_id)?.name || '—';
    const priceText = cost ? `${Number(cost.purchase_price).toLocaleString('ko-KR')}원` : '등록된 매입단가 없음';
    const listPriceText = cost?.list_price != null ? `${Number(cost.list_price).toLocaleString('ko-KR')}원` : '—';
    const enteredText = cost ? (cost.updated_at ? cost.updated_at.slice(0, 10) : '최초 등록값(일자 미확인)') : '—';
    const row = document.createElement('tr');
    const isEditing = editingCostProductId === product.id;

    const nameCell = document.createElement('td'); nameCell.textContent = product.name;
    const supplierCell = document.createElement('td'); supplierCell.textContent = supplierName;
    const priceCell = document.createElement('td');
    const listCell = document.createElement('td'); listCell.textContent = listPriceText;
    const dateCell = document.createElement('td'); dateCell.textContent = enteredText;
    const actionCell = document.createElement('td');

    if (isEditing) {
      const input = document.createElement('input');
      input.type = 'text';
      input.inputMode = 'numeric';
      input.className = 'cost-inline-input';
      input.setAttribute('aria-label', `${product.name} 매입단가`);
      input.value = cost?.purchase_price != null ? String(cost.purchase_price) : '';
      priceCell.append(input);

      const actions = document.createElement('div');
      actions.className = 'cost-lookup-actions';
      const saveBtn = document.createElement('button');
      saveBtn.type = 'button'; saveBtn.className = 'login-button cost-save-btn'; saveBtn.textContent = '저장';
      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button'; cancelBtn.className = 'msg-choice cost-cancel-btn'; cancelBtn.textContent = '취소';

      const commitInline = async () => {
        const parsed = parseUnitCostValue(input.value);
        if (parsed == null) {
          costLookupMessage.hidden = false;
          costLookupMessage.textContent = '매입단가는 0원 이상의 숫자로 입력해 주세요.';
          input.focus();
          return;
        }
        saveBtn.disabled = true; cancelBtn.disabled = true; saveBtn.textContent = '저장 중…';
        try {
          const saved = await saveProductUnitCost(product.id, parsed);
          editingCostProductId = null;
          renderCostLookup(costLookupSearch.value, `${product.name} 매입단가를 ${saved.toLocaleString('ko-KR')}원으로 수정했습니다.`);
          renderProducts(productSearch.value);
          if (saleProductValue.value === product.code) setSaleUnitCost(saved);
        } catch (error) {
          costLookupMessage.hidden = false;
          costLookupMessage.textContent = error.message;
          saveBtn.disabled = false; cancelBtn.disabled = false; saveBtn.textContent = '저장';
        }
      };
      saveBtn.addEventListener('click', commitInline);
      cancelBtn.addEventListener('click', () => { editingCostProductId = null; renderCostLookup(costLookupSearch.value); });
      input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') { event.preventDefault(); commitInline(); }
        else if (event.key === 'Escape') { event.preventDefault(); editingCostProductId = null; renderCostLookup(costLookupSearch.value); }
      });
      actions.append(saveBtn, cancelBtn);
      actionCell.append(actions);
      queueMicrotask(() => { input.focus(); input.select(); });
    } else {
      priceCell.textContent = priceText;
      const editBtn = document.createElement('button');
      editBtn.type = 'button'; editBtn.className = 'link-button cost-edit-btn'; editBtn.textContent = '수정';
      editBtn.addEventListener('click', () => { editingCostProductId = product.id; renderCostLookup(costLookupSearch.value); });
      actionCell.append(editBtn);
    }

    row.append(nameCell, supplierCell, priceCell, listCell, dateCell, actionCell);
    return row;
  }));
}

function prepareCostLookup() {
  costLookupSearch.disabled = false;
  costLookupMicButton.disabled = !costLookupRecognition;
  costLookupSearch.value = '';
  renderCostLookup('');
}

costLookupSearch.addEventListener('input', () => renderCostLookup(costLookupSearch.value));
costLookupMicButton.addEventListener('click', () => {
  if (!costLookupRecognition) return;
  costLookupMicButton.classList.add('listening');
  costLookupMessage.hidden = false;
  costLookupMessage.textContent = '듣는 중... 상품명을 말씀해 주세요.';
  try { costLookupRecognition.start(); } catch { costLookupMicButton.classList.remove('listening'); }
});

const legacySalesMonth = document.querySelector('#legacySalesMonth');
const legacySalesSearch = document.querySelector('#legacySalesSearch');
const legacySalesSummary = document.querySelector('#legacySalesSummary');
const legacySalesMonthSummary = document.querySelector('#legacySalesMonthSummary');
const legacySalesRows = document.querySelector('#legacySalesRows');
const legacySalesHead = document.querySelector('#legacySalesHead');
const legacySalesEmpty = document.querySelector('#legacySalesEmpty');
const legacySalesChart = document.querySelector('#legacySalesChart');
const legacySalesChartAxis = document.querySelector('#legacySalesChartAxis');
const dashboardTrendPanel = document.querySelector('#dashboardTrendPanel');
const dashboardTrendChart = document.querySelector('#dashboardTrendChart');
const dashboardTrendEmpty = document.querySelector('#dashboardTrendEmpty');
const legacySalesChartTitle = document.querySelector('#legacySalesChartTitle');
const legacySalesChartLegend = document.querySelector('#legacySalesChartLegend');
const legacySalesViewTabs = document.querySelector('#legacySalesViewTabs');
let legacySalesView = 'daily';
const weekdayLabel = ['일', '월', '화', '수', '목', '금', '토'];
// 2024~2026 대한민국 공휴일·명절(대체공휴일 포함). 매출 데이터 기간(2024-03~2026-10)만 다룸
const KOREA_HOLIDAYS = {
  '2024-03-01': '삼일절', '2024-05-05': '어린이날', '2024-05-06': '대체공휴일', '2024-05-15': '부처님오신날',
  '2024-06-06': '현충일', '2024-08-15': '광복절',
  '2024-09-16': '추석연휴', '2024-09-17': '추석', '2024-09-18': '추석연휴',
  '2024-10-03': '개천절', '2024-10-09': '한글날', '2024-12-25': '크리스마스',
  '2025-01-01': '신정', '2025-01-28': '설날연휴', '2025-01-29': '설날', '2025-01-30': '설날연휴',
  '2025-03-01': '삼일절', '2025-03-03': '대체공휴일',
  '2025-05-05': '어린이날·부처님오신날', '2025-05-06': '대체공휴일', '2025-06-06': '현충일', '2025-08-15': '광복절',
  '2025-10-03': '개천절', '2025-10-05': '추석연휴', '2025-10-06': '추석', '2025-10-07': '추석연휴',
  '2025-10-08': '대체공휴일', '2025-10-09': '한글날', '2025-12-25': '크리스마스',
  '2026-01-01': '신정', '2026-02-16': '설날연휴', '2026-02-17': '설날', '2026-02-18': '설날연휴',
  '2026-03-01': '삼일절', '2026-03-02': '대체공휴일', '2026-05-05': '어린이날', '2026-05-24': '부처님오신날',
  '2026-05-25': '대체공휴일', '2026-06-06': '현충일', '2026-08-15': '광복절', '2026-08-17': '대체공휴일',
  '2026-09-24': '추석연휴', '2026-09-25': '추석', '2026-09-26': '추석연휴', '2026-10-03': '개천절',
  '2026-10-05': '대체공휴일', '2026-10-09': '한글날', '2026-12-25': '크리스마스'
};
function dateMeta(dateText) {
  const day = new Date(`${dateText}T00:00:00`).getDay();
  const holiday = KOREA_HOLIDAYS[dateText];
  return { dow: day, weekday: weekdayLabel[day], isWeekend: day === 0 || day === 6, holiday };
}

// 약국 영업 규칙: 월~토 영업, 일요일·공휴일 휴무(실데이터 기준 해당일 매출이 사실상 0에 수렴)
function isClosedDay(meta) {
  return meta.dow === 0 || !!meta.holiday;
}

async function loadLegacySales() {
  try {
    legacySales = await apiAll('sales_legacy?select=id,product_id,sold_on,product_name_raw,quantity,unit_price,unit_cost,amount,profit,margin_rate&order=sold_on.desc');
  } catch {
    legacySalesSummary.textContent = '매출 데이터를 불러오지 못했습니다.';
    return;
  }
  if (!legacySales.length) {
    legacySalesSummary.textContent = '등록된 매출 데이터가 없습니다.';
    return;
  }
  const dates = legacySales.map((row) => row.sold_on).sort();
  const totalAmount = legacySales.reduce((sum, row) => sum + Number(row.amount || 0), 0);
  legacySalesSummary.textContent = `총 ${legacySales.length.toLocaleString('ko-KR')}건 · ${dates[0]} ~ ${dates.at(-1)} · 누적 매출액 ${won(totalAmount)}`;
  const months = [...new Set(legacySales.map((row) => row.sold_on.slice(0, 7)))].sort().reverse();
  selectedLegacySalesMonth = months.includes(selectedLegacySalesMonth) ? selectedLegacySalesMonth : months[0];
  legacySalesMonth.replaceChildren(...months.map((month) => new Option(`${month.slice(0, 4)}년 ${Number(month.slice(5, 7))}월`, month, false, month === selectedLegacySalesMonth)));
  renderLegacySales();
}

function monthLabel(month) {
  return `${month.slice(0, 4)}년 ${Number(month.slice(5, 7))}월`;
}

function shiftMonth(month, offset) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + offset, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

// 막대마다 숫자를 다 적으면 일자 라벨과 겹쳐 복잡해지므로, 왼쪽에 간단한 눈금(Y축)만 두고
// 정확한 금액은 막대에 마우스를 올리면(title) 보이게 한다.
function setBarChart(items, formatAxisValue = wonShort) {
  legacySalesChart.classList.remove('weather-mode');
  legacySalesChartAxis.hidden = !items.length;
  if (!items.length) { legacySalesChart.replaceChildren(); return; }
  const max = Math.max(...items.map((d) => Math.abs(d.amount)), 1);
  legacySalesChartAxis.replaceChildren(...[max, max / 2, 0].map((value) => {
    const tick = document.createElement('span');
    tick.textContent = formatAxisValue(value);
    return tick;
  }));
  legacySalesChart.replaceChildren(...items.map(({ label, amount, title, cls }) => {
    const item = document.createElement('div');
    item.className = `bar-item${cls ? ' ' + cls : ''}`;
    if (title) item.title = title;
    const bar = document.createElement('i');
    bar.style.height = `${Math.max((Math.abs(amount) / max) * 100, amount !== 0 ? 3 : 0)}%`;
    item.append(bar, document.createTextNode(label));
    return item;
  }));
}

const LEGACY_SALES_COL_WIDTH = {
  '일자': 104, '요일': 72, '수량': 84, '단가': 96, '판매단가': 104, '매입단가': 104, '수익': 120, '금액': 110, '마진율': 72,
  '건수': 72, '비중': 68, '평균마진율': 94, '거래건수': 86, '전월대비': 86,
  '전년동월대비': 104, '건당 평균금액': 104, '매출액': 110,
  '예상기온': 90, '예상강수': 90, '공휴일': 90, '예측 매출액': 120, '추정인구': 100,
};

function setTableHead(labels, wideIndex) {
  legacySalesHead.replaceChildren();
  const numericLabels = new Set(['수량', '단가', '판매단가', '매입단가', '수익', '금액', '마진율', '건수', '비중', '평균마진율', '거래건수', '전월대비', '전년동월대비', '건당 평균금액', '매출액', '예상기온', '예상강수', '예측 매출액', '추정인구']);
  const tr = document.createElement('tr');
  labels.forEach((label, i) => {
    const th = document.createElement('th');
    th.textContent = label;
    th.scope = 'col';
    th.classList.toggle('numeric', numericLabels.has(label));
    if (i === wideIndex) { th.classList.add('col-wide'); th.style.width = label === '상품명' ? '160px' : '280px'; }
    else th.style.width = `${LEGACY_SALES_COL_WIDTH[label] || 90}px`;
    tr.append(th);
  });
  legacySalesHead.append(tr);
  const wrap = legacySalesRows.closest('.table-wrap');
  wrap.tabIndex = 0;
  wrap.setAttribute('role', 'region');
  wrap.setAttribute('aria-label', '매출 상세 표 · 좌우와 위아래로 스크롤하여 확인하세요');
}

function setRows(rowsData, wideIndex, totalCells) {
  legacySalesRows.replaceChildren();
  if (totalCells) {
    const totalTr = document.createElement('tr');
    totalTr.className = 'legacy-sales-total-row';
    totalCells.forEach((value, i) => { const td = document.createElement('td'); td.textContent = value; if (legacySalesHead.querySelectorAll('th')[i]?.classList.contains('numeric')) td.classList.add('numeric'); if (i === wideIndex) td.classList.add('col-wide'); totalTr.append(td); });
    legacySalesRows.append(totalTr);
  }
  rowsData.forEach(({ cells, cls }) => {
    const tr = document.createElement('tr');
    if (cls) tr.className = cls;
    cells.forEach((value, i) => {
      const td = document.createElement('td');
      td.textContent = value;
      if (legacySalesHead.querySelectorAll('th')[i]?.classList.contains('numeric')) td.classList.add('numeric');
      if (i === wideIndex) td.classList.add('col-wide');
      tr.append(td);
    });
    legacySalesRows.append(tr);
  });
}

function marginPct(row) {
  return row.margin_rate == null ? null : Number(row.margin_rate) * 100;
}

function legacySaleProfit(row) {
  if (row.profit != null && Number.isFinite(Number(row.profit))) return Number(row.profit);
  if ([row.amount, row.quantity, row.unit_cost].some((value) => value == null || !Number.isFinite(Number(value)))) return null;
  return Number(row.amount) - Number(row.quantity) * Number(row.unit_cost);
}

function renderDailyView(rows) {
  const byDay = new Map();
  rows.forEach((row) => byDay.set(row.sold_on, (byDay.get(row.sold_on) || 0) + Number(row.amount || 0)));
  const [year, month] = selectedLegacySalesMonth.split('-').map(Number);
  const daysInMonth = new Date(year, month, 0).getDate();
  const dayAmounts = [];
  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateText = `${selectedLegacySalesMonth}-${String(day).padStart(2, '0')}`;
    dayAmounts.push({ day, dateText, amount: byDay.get(dateText) || 0, meta: dateMeta(dateText) });
  }
  setBarChart(dayAmounts.map(({ day, dateText, amount, meta }) => ({
    label: String(day), amount,
    cls: meta.holiday ? 'holiday' : meta.isWeekend ? 'weekend' : '',
    title: `${dateText} (${meta.weekday})${meta.holiday ? ' · ' + meta.holiday : ''} · ${won(amount)}`,
  })));
  setTableHead(['일자', '요일', '상품명', '수량', '판매단가', '매입단가', '매출액', '마진율', '수익'], 2);
  if (!rows.length) { setRows([], 2, null); return; }
  const totalAmount = rows.reduce((sum, row) => sum + Number(row.amount || 0), 0);
  const totalQty = rows.reduce((sum, row) => sum + Number(row.quantity || 0), 0);
  const profits = rows.map(legacySaleProfit).filter((value) => value != null);
  const totalProfit = profits.reduce((sum, value) => sum + value, 0);
  const missingProfit = rows.length - profits.length;
  const profitNote = document.querySelector('#legacySalesProfitNote');
  profitNote.textContent = `판매단가·매입단가는 엑셀에 저장된 값입니다. 수익은 엑셀의 수익을 우선 표시하고, 없으면 매출액 − 수량 × 매입단가로 계산합니다.${missingProfit ? ` 수익을 확인할 수 없는 ${missingProfit.toLocaleString('ko-KR')}건은 —로 표시하며 수익 합계에서 제외합니다.` : ''}`;
  setRows(rows.map((row) => {
    const meta = dateMeta(row.sold_on);
    const weekdayText = meta.holiday ? `${meta.weekday} · ${meta.holiday}` : meta.weekday;
    return {
      cls: meta.holiday ? 'is-holiday' : meta.isWeekend ? 'is-weekend' : '',
      cells: [row.sold_on, weekdayText, row.product_name_raw, row.quantity == null ? '—' : countText(Number(row.quantity)), row.unit_price == null ? '—' : won(row.unit_price), row.unit_cost == null ? '—' : won(row.unit_cost), won(row.amount), row.margin_rate == null ? '—' : `${marginPct(row).toFixed(1)}%`, legacySaleProfit(row) == null ? '—' : won(legacySaleProfit(row))],
    };
  }), 2, ['합계', '', `${rows.length.toLocaleString('ko-KR')}건`, totalQty.toLocaleString('ko-KR'), '—', '—', won(totalAmount), '—', profits.length ? `${won(totalProfit)}${missingProfit ? ' (확인분)' : ''}` : '—']);
}

function renderProductView(rows) {
  const byProduct = new Map();
  rows.forEach((row) => {
    const key = row.product_name_raw;
    const entry = byProduct.get(key) || { name: key, qty: 0, amount: 0, marginSum: 0, marginCount: 0, count: 0 };
    entry.qty += Number(row.quantity || 0);
    entry.amount += Number(row.amount || 0);
    entry.count += 1;
    if (row.margin_rate != null) { entry.marginSum += Number(row.margin_rate); entry.marginCount += 1; }
    byProduct.set(key, entry);
  });
  const list = [...byProduct.values()].sort((a, b) => b.amount - a.amount);
  const totalAmount = list.reduce((sum, e) => sum + e.amount, 0);
  setBarChart(list.slice(0, 12).map((e) => ({ label: e.name.length > 6 ? e.name.slice(0, 5) + '…' : e.name, amount: e.amount, title: `${e.name} · ${won(e.amount)}` })));
  setTableHead(['상품명', '건수', '수량', '매출액', '비중', '평균마진율'], 0);
  if (!list.length) { setRows([], 0, null); return; }
  const totalQty = list.reduce((sum, e) => sum + e.qty, 0);
  setRows(list.map((e) => ({
    cells: [e.name, `${e.count.toLocaleString('ko-KR')}건`, e.qty.toLocaleString('ko-KR'), won(e.amount), `${((e.amount / totalAmount) * 100).toFixed(1)}%`, e.marginCount ? `${((e.marginSum / e.marginCount) * 100).toFixed(1)}%` : '—'],
  })), 0, ['합계', `${rows.length.toLocaleString('ko-KR')}건`, totalQty.toLocaleString('ko-KR'), won(totalAmount), '100%', '—']);
}

function renderWeekdayView(rows) {
  const buckets = weekdayLabel.map((label, idx) => ({ idx, label, amount: 0, qty: 0, count: 0 }));
  rows.forEach((row) => {
    const idx = new Date(`${row.sold_on}T00:00:00`).getDay();
    buckets[idx].amount += Number(row.amount || 0);
    buckets[idx].qty += Number(row.quantity || 0);
    buckets[idx].count += 1;
  });
  setBarChart(buckets.map((b) => ({ label: b.label, amount: b.amount, cls: b.idx === 0 || b.idx === 6 ? 'weekend' : '', title: `${b.label}요일 · ${won(b.amount)}` })));
  setTableHead(['요일', '거래건수', '수량', '매출액', '건당 평균금액'], 3);
  const totalAmount = buckets.reduce((sum, b) => sum + b.amount, 0);
  const totalQty = buckets.reduce((sum, b) => sum + b.qty, 0);
  const totalCount = buckets.reduce((sum, b) => sum + b.count, 0);
  setRows(buckets.map((b) => ({
    cls: b.idx === 0 || b.idx === 6 ? 'is-weekend' : '',
    cells: [`${b.label}요일`, `${b.count.toLocaleString('ko-KR')}건`, b.qty.toLocaleString('ko-KR'), won(b.amount), b.count ? won(Math.round(b.amount / b.count)) : '—'],
  })), 3, ['합계', `${totalCount.toLocaleString('ko-KR')}건`, totalQty.toLocaleString('ko-KR'), won(totalAmount), totalCount ? won(Math.round(totalAmount / totalCount)) : '—']);
}

function renderMarginView(rows) {
  const byProduct = new Map();
  rows.forEach((row) => {
    if (row.margin_rate == null) return;
    const key = row.product_name_raw;
    const entry = byProduct.get(key) || { name: key, amount: 0, marginSum: 0, marginCount: 0 };
    entry.amount += Number(row.amount || 0);
    entry.marginSum += Number(row.margin_rate);
    entry.marginCount += 1;
    byProduct.set(key, entry);
  });
  const list = [...byProduct.values()].map((e) => ({ ...e, avgMargin: (e.marginSum / e.marginCount) * 100 })).sort((a, b) => a.avgMargin - b.avgMargin);
  setBarChart(list.slice(0, 12).map((e) => ({ label: e.name.length > 6 ? e.name.slice(0, 5) + '…' : e.name, amount: e.avgMargin, cls: e.avgMargin < 15 ? 'holiday' : e.avgMargin < 25 ? 'weekend' : '', title: `${e.name} · 평균마진율 ${e.avgMargin.toFixed(1)}%` })), (v) => `${v.toFixed(0)}%`);
  setTableHead(['상품명', '매출액', '평균마진율'], 0);
  if (!list.length) { setRows([], 0, null); return; }
  const totalAmount = list.reduce((sum, e) => sum + e.amount, 0);
  const weightedMargin = list.reduce((sum, e) => sum + e.avgMargin * e.amount, 0) / (totalAmount || 1);
  setRows(list.map((e) => ({
    cls: e.avgMargin < 15 ? 'is-holiday' : '',
    cells: [e.name, won(e.amount), `${e.avgMargin.toFixed(1)}%`],
  })), 0, ['합계(매출 가중평균)', won(totalAmount), `${weightedMargin.toFixed(1)}%`]);
}

function monthTotals(month) {
  const keyword = legacySalesSearch.value.trim();
  const rows = legacySales.filter((row) => row.sold_on.startsWith(month) && matchesKoreanText(row.product_name_raw, keyword));
  return { month, amount: rows.reduce((sum, row) => sum + Number(row.amount || 0), 0), qty: rows.reduce((sum, row) => sum + Number(row.quantity || 0), 0), count: rows.length };
}

function renderRecent3mView() {
  const months = [shiftMonth(selectedLegacySalesMonth, -2), shiftMonth(selectedLegacySalesMonth, -1), selectedLegacySalesMonth];
  const totals = months.map(monthTotals);
  setBarChart(totals.map((t) => ({ label: monthLabel(t.month).replace('년 ', '.').replace('월', ''), amount: t.amount, title: `${monthLabel(t.month)} · ${won(t.amount)}` })));
  setTableHead(['월', '거래건수', '수량', '매출액', '전월대비'], 3);
  setRows(totals.map((t, i) => {
    const prev = i > 0 ? totals[i - 1].amount : null;
    const diff = prev != null && prev > 0 ? ((t.amount - prev) / prev) * 100 : null;
    return { cls: diff != null && diff > 0 ? 'is-diff-up' : diff != null && diff < 0 ? 'is-diff-down' : '', cells: [monthLabel(t.month), `${t.count.toLocaleString('ko-KR')}건`, t.qty.toLocaleString('ko-KR'), won(t.amount), diff == null ? '—' : `${diff > 0 ? '+' : ''}${diff.toFixed(1)}%`] };
  }), 3, null);
}

function renderYoyView() {
  const thisMonth = monthTotals(selectedLegacySalesMonth);
  const lastYear = monthTotals(shiftMonth(selectedLegacySalesMonth, -12));
  setBarChart([
    { label: monthLabel(lastYear.month), amount: lastYear.amount, title: `${monthLabel(lastYear.month)} · ${won(lastYear.amount)}` },
    { label: monthLabel(thisMonth.month), amount: thisMonth.amount, title: `${monthLabel(thisMonth.month)} · ${won(thisMonth.amount)}` },
  ]);
  setTableHead(['월', '거래건수', '수량', '매출액', '전년동월대비'], 3);
  const diff = lastYear.amount > 0 ? ((thisMonth.amount - lastYear.amount) / lastYear.amount) * 100 : null;
  setRows([
    { cells: [monthLabel(lastYear.month), `${lastYear.count.toLocaleString('ko-KR')}건`, lastYear.qty.toLocaleString('ko-KR'), won(lastYear.amount), '—'] },
    { cls: diff != null && diff > 0 ? 'is-diff-up' : diff != null && diff < 0 ? 'is-diff-down' : '', cells: [monthLabel(thisMonth.month), `${thisMonth.count.toLocaleString('ko-KR')}건`, thisMonth.qty.toLocaleString('ko-KR'), won(thisMonth.amount), diff == null ? '데이터 없음' : `${diff > 0 ? '+' : ''}${diff.toFixed(1)}%`] },
  ], 3, null);
}

// ---------- 날씨·생활인구 상관분석 및 향후 2주 매출 예측 ----------
let environmentalWeather = [];
let dongPopulationDaily = [];
let weatherPopLoaded = false;
let weatherPopPromise = null;
let weatherForecastCache = null;
let weatherForecastPromise = null;
let weatherModelCache = null;

async function ensureWeatherPopData() {
  if (weatherPopLoaded) return;
  if (!weatherPopPromise) weatherPopPromise = (async () => {
    try {
      [environmentalWeather, dongPopulationDaily] = await Promise.all([
        apiAll('environmental_data?select=date,temp_mean,precipitation_mm,humidity_mean&order=date.asc'),
        apiAll('dong_population_daily?select=measured_on,avg_population,business_hours_avg&order=measured_on.asc'),
      ]);
    } catch { environmentalWeather = []; dongPopulationDaily = []; }
    weatherPopLoaded = true;
  })();
  return weatherPopPromise;
}

async function fetchForecastWeather() {
  const query = new URLSearchParams({
    latitude: '37.5486', longitude: '127.1248', timezone: 'Asia/Seoul', forecast_days: '14',
    daily: 'weather_code,temperature_2m_mean,temperature_2m_max,temperature_2m_min,precipitation_sum',
  });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  let response;
  try { response = await fetch(`https://api.open-meteo.com/v1/forecast?${query}`, { signal: controller.signal }); }
  finally { clearTimeout(timeout); }
  if (!response.ok) throw new Error('예보를 불러오지 못했습니다.');
  const { daily } = await response.json();
  return daily.time.map((date, i) => ({
    date, weatherCode: daily.weather_code[i], temp: daily.temperature_2m_mean[i],
    tempMax: daily.temperature_2m_max[i], tempMin: daily.temperature_2m_min[i], precip: daily.precipitation_sum[i],
  }));
}

async function ensureForecastWeather() {
  if (weatherForecastCache) return;
  if (!weatherForecastPromise) weatherForecastPromise = (async () => {
    try { weatherForecastCache = await fetchForecastWeather(); } catch { weatherForecastCache = []; }
  })();
  return weatherForecastPromise;
}

function dot(a, b) { return a.reduce((sum, v, i) => sum + v * b[i], 0); }

function pearson(xs, ys) {
  const n = xs.length;
  if (n < 2) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0, dx2 = 0, dy2 = 0;
  for (let i = 0; i < n; i += 1) {
    const dx = xs[i] - mx, dy = ys[i] - my;
    num += dx * dy; dx2 += dx * dx; dy2 += dy * dy;
  }
  const denom = Math.sqrt(dx2 * dy2);
  return denom === 0 ? null : num / denom;
}

// 가우스-조던 소거법으로 (XtX)beta = Xty 를 풀어 다중선형회귀 계수를 구한다
function solveLinear(A, b) {
  const n = A.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let r = col + 1; r < n; r += 1) if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    if (Math.abs(M[pivot][col]) < 1e-9) return null;
    [M[col], M[pivot]] = [M[pivot], M[col]];
    const pv = M[col][col];
    for (let c = col; c <= n; c += 1) M[col][c] /= pv;
    for (let r = 0; r < n; r += 1) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let c = col; c <= n; c += 1) M[r][c] -= factor * M[col][c];
    }
  }
  return M.map((row) => row[n]);
}

function fitOLS(X, y) {
  const n = X.length, k = X[0].length;
  const XtX = Array.from({ length: k }, () => new Array(k).fill(0));
  const Xty = new Array(k).fill(0);
  for (let i = 0; i < n; i += 1) {
    for (let a = 0; a < k; a += 1) {
      Xty[a] += X[i][a] * y[i];
      for (let b = 0; b < k; b += 1) XtX[a][b] += X[i][a] * X[i][b];
    }
  }
  return solveLinear(XtX, Xty);
}

// 요일·명절·기온·강수로 생활인구를 추정하는 보조 모델. 실측 생활인구가 있는 기간(약 6개월)으로
// 학습해, 그 패턴을 전체 매출 학습 기간과 미래 예보일에도 적용할 수 있게 한다.
let populationModelCache;
function buildPopulationModel() {
  if (populationModelCache !== undefined) return populationModelCache;
  const weatherByDate = new Map(environmentalWeather.map((w) => [w.date, w]));
  const rows = dongPopulationDaily.map((p) => {
    const w = weatherByDate.get(p.measured_on);
    if (!w || w.temp_mean == null) return null;
    const meta = dateMeta(p.measured_on);
    return {
      pop: Number(p.business_hours_avg), temp: Number(w.temp_mean), precip: Number(w.precipitation_mm || 0),
      isWeekend: meta.isWeekend ? 1 : 0, isHoliday: meta.holiday ? 1 : 0,
    };
  }).filter(Boolean);
  if (rows.length < 20) { populationModelCache = null; return null; }
  const beta = fitOLS(rows.map((r) => [1, r.isWeekend, r.isHoliday, r.temp, r.precip]), rows.map((r) => r.pop));
  populationModelCache = beta ? { beta, n: rows.length } : null;
  return populationModelCache;
}

function estimatePopulation(popModel, meta, temp, precip) {
  return popModel && temp != null ? dot([1, meta.isWeekend ? 1 : 0, meta.holiday ? 1 : 0, temp, precip], popModel.beta) : null;
}

// 월~금(5개 더미, 토요일 기준) · 기온 · 강수 · 추정 생활인구 · 장기추세 · 연중 계절성(사인/코사인)
// · 전주 동요일 매출(lag7) · 최근7일 평균매출(roll7) 로 구성한 특징 벡터 빌더.
// 일요일·공휴일은 영업을 안 해 매출이 사실상 0으로 수렴하므로(실데이터로 확인) 회귀 대상에서 아예
// 뺀다 — "추정"이 필요한 변동이 아니라 영업 규칙이기 때문.
// 넥스가드·프론트라인·브라벡토(진드기 예방약) 실매출을 월별로 뽑아보면 4~7월이 다른 달보다
// 뚜렷이 높다(예: 5월 250만원 대 1월 31만원). 반려동물 종합백신(리컴비텍)은 4월에만 반짝 올라
// 진드기 성수기와 시기가 거의 겹쳐서, 별도 변수로 쪼개봐야 다중공선성만 생기고 얻는 정보가 없다
// — 그래서 "진드기 예방 성수기" 하나로 합쳐서 반영한다.
function isTickSeason(month) {
  return month >= 4 && month <= 7;
}

function makeFeatureBuilder(hasPop) {
  const names = ['intercept', 'mon', 'tue', 'wed', 'thu', 'fri', 'temp', 'precip', 'tick'];
  if (hasPop) names.push('pop');
  names.push('trend', 'sin', 'cos', 'lag7', 'roll7');
  const index = Object.fromEntries(names.map((n, i) => [n, i]));
  function build(ctx) {
    const row = new Array(names.length).fill(0);
    row[index.intercept] = 1;
    if (ctx.dow === 1) row[index.mon] = 1;
    if (ctx.dow === 2) row[index.tue] = 1;
    if (ctx.dow === 3) row[index.wed] = 1;
    if (ctx.dow === 4) row[index.thu] = 1;
    if (ctx.dow === 5) row[index.fri] = 1;
    row[index.temp] = ctx.temp;
    row[index.precip] = ctx.precip;
    row[index.tick] = ctx.tick ? 1 : 0;
    if (hasPop) row[index.pop] = (ctx.pop || 0) / 1000;
    row[index.trend] = ctx.trend;
    row[index.sin] = ctx.sinDoy;
    row[index.cos] = ctx.cosDoy;
    row[index.lag7] = ctx.lag7 / 10000;
    row[index.roll7] = ctx.roll7 / 10000;
    return row;
  }
  return { build, index, names };
}

function dayOfYear(d) {
  return Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000);
}

// 요일·명절·기온·강수·추정 생활인구·계절성·전주 동요일 매출·최근7일 평균매출로 영업일 매출을
// 설명하는 경량 회귀 모델 (휴무일 제외). GitHub의 Rossmann Store Sales 류 소매 매출 예측 프로젝트들이
// 공통으로 쓰는 lag/rolling 매출, 요일 더미, 계절성(월/계절) 특징을 참고해 구성했다.
function buildWeatherModel() {
  if (weatherModelCache) return weatherModelCache;
  if (!legacySales.length || !environmentalWeather.length) return null;
  const popModel = buildPopulationModel();
  const salesByDate = new Map();
  legacySales.forEach((row) => salesByDate.set(row.sold_on, (salesByDate.get(row.sold_on) || 0) + Number(row.amount || 0)));
  const weatherByDate = new Map(environmentalWeather.map((w) => [w.date, w]));
  const popByDate = new Map(dongPopulationDaily.map((p) => [p.measured_on, Number(p.business_hours_avg)]));
  const salesDates = [...salesByDate.keys()].sort();
  const minDateObj = new Date(`${salesDates[0]}T00:00:00`);
  const maxDateObj = new Date(`${salesDates.at(-1)}T00:00:00`);
  const allDays = [];
  for (let d = new Date(minDateObj); d <= maxDateObj; d.setDate(d.getDate() + 1)) {
    const dateText = d.toISOString().slice(0, 10);
    const w = weatherByDate.get(dateText);
    const meta = dateMeta(dateText);
    const temp = w && w.temp_mean != null ? Number(w.temp_mean) : null;
    const precip = w ? Number(w.precipitation_mm || 0) : null;
    const pop = popByDate.has(dateText) ? popByDate.get(dateText) : estimatePopulation(popModel, meta, temp, precip);
    const doy = dayOfYear(d);
    allDays.push({
      date: dateText, amount: salesByDate.get(dateText) || 0, temp, precip, pop,
      dow: meta.dow, closed: isClosedDay(meta), tick: isTickSeason(d.getMonth() + 1),
      trend: Math.round((d - minDateObj) / 86400000),
      sinDoy: Math.sin((2 * Math.PI * doy) / 365.25), cosDoy: Math.cos((2 * Math.PI * doy) / 365.25),
    });
  }
  const builder = makeFeatureBuilder(!!popModel);
  const trainRows = [];
  allDays.forEach((d, i) => {
    if (d.closed || d.temp == null || i < 7) return;
    const lag7 = allDays[i - 7].amount;
    const roll7 = allDays.slice(i - 7, i).reduce((s, x) => s + x.amount, 0) / 7;
    trainRows.push({ ...d, lag7, roll7 });
  });
  if (trainRows.length < 30) return null;
  const X = trainRows.map((d) => builder.build(d));
  const y = trainRows.map((d) => d.amount);
  const beta = fitOLS(X, y);
  if (!beta) return null;
  const predicted = X.map((row) => dot(row, beta));
  const meanY = y.reduce((a, b) => a + b, 0) / y.length;
  const ssTot = y.reduce((s, v) => s + (v - meanY) ** 2, 0);
  const ssRes = y.reduce((s, v, i) => s + (v - predicted[i]) ** 2, 0);
  const r2 = ssTot > 0 ? 1 - ssRes / ssTot : null;
  const pearsonTemp = pearson(trainRows.map((d) => d.temp), y);
  const pearsonPrecip = pearson(trainRows.map((d) => d.precip), y);
  const popPairs = trainRows.filter((d) => popByDate.has(d.date));
  const pearsonPop = popPairs.length >= 10 ? pearson(popPairs.map((d) => d.pop), popPairs.map((d) => d.amount)) : null;
  weatherModelCache = {
    beta, builder, allDays, trainRows, r2, pearsonTemp, pearsonPrecip, pearsonPop,
    popN: popPairs.length, minDateObj, popModel, hasPop: !!popModel,
    rmse: Math.sqrt(ssRes / y.length),
  };
  return weatherModelCache;
}

// 학습 마지막 날짜 다음날부터 예보 첫째 날 전날까지(이미 지난 날이라 실측 날씨는 있지만 매출 기록이
// 없는 공백 구간)를 먼저 하루씩 예측해 이어 붙이고(가교 구간), 그 다음 예보 기간을 이어서 예측한다.
// lag7·최근7일 평균매출이 끊기지 않게 하려는 목적 — 예보 구간만 뚝 떼어 보면 지난 한 주 흐름을
// 반영 못 한다.
function forecastWeatherSales(model) {
  const allDays = model.allDays.slice();
  const weatherByDate = new Map(environmentalWeather.map((w) => [w.date, w]));
  function pushDay(dateText, temp, precip, weatherCode) {
    const meta = dateMeta(dateText);
    const i = allDays.length;
    const pop = estimatePopulation(model.popModel, meta, temp, precip);
    const doy = dayOfYear(new Date(`${dateText}T00:00:00`));
    const closed = isClosedDay(meta);
    let amount = 0;
    if (!closed && i >= 7 && temp != null) {
      const lag7 = allDays[i - 7].amount;
      const roll7 = allDays.slice(i - 7, i).reduce((s, x) => s + x.amount, 0) / 7;
      const trend = Math.round((new Date(`${dateText}T00:00:00`) - model.minDateObj) / 86400000);
      const row = model.builder.build({
        dow: meta.dow, temp, precip, pop, trend, tick: isTickSeason(new Date(`${dateText}T00:00:00`).getMonth() + 1),
        sinDoy: Math.sin((2 * Math.PI * doy) / 365.25), cosDoy: Math.cos((2 * Math.PI * doy) / 365.25),
        lag7, roll7,
      });
      amount = Math.max(0, dot(row, model.beta));
    }
    const entry = { date: dateText, amount, temp, precip, pop, dow: meta.dow, closed, meta, weatherCode };
    allDays.push(entry);
    return entry;
  }
  const firstForecastDate = weatherForecastCache[0]?.date;
  if (firstForecastDate) {
    const cursor = new Date(`${allDays.at(-1).date}T00:00:00`);
    cursor.setDate(cursor.getDate() + 1);
    const firstForecastObj = new Date(`${firstForecastDate}T00:00:00`);
    while (cursor < firstForecastObj) {
      const dateText = cursor.toISOString().slice(0, 10);
      const w = weatherByDate.get(dateText);
      pushDay(dateText, w && w.temp_mean != null ? Number(w.temp_mean) : null, w ? Number(w.precipitation_mm || 0) : null, null);
      cursor.setDate(cursor.getDate() + 1);
    }
  }
  const forecast = weatherForecastCache.map((f) => {
    const entry = pushDay(f.date, Number(f.temp), Number(f.precip), f.weatherCode);
    return { ...entry, tempMax: Number(f.tempMax), tempMin: Number(f.tempMin) };
  });
  return { forecast, extended: allDays };
}

// 일~토 달력 모양으로 배열: 첫 예보일의 요일만큼 앞을 비우고 시작한다
function renderWeatherCalendar(forecast) {
  const headCells = weekdayLabel.map((label, i) => `<div class="weather-cal-head${i === 0 ? ' sun' : i === 6 ? ' sat' : ''}">${label}</div>`).join('');
  const leading = forecast.length ? forecast[0].meta.dow : 0;
  const emptyCells = Array.from({ length: leading }, () => '<div class="weather-cal-empty"></div>').join('');
  const dayCells = forecast.map((f) => `<article class="weather-day forecast${f.meta.holiday ? ' is-holiday' : f.closed ? ' is-closed' : ''}">
    <span class="weather-icon">${weatherIcon(f.weatherCode, f.precip)}</span>
    <strong>${Number(f.date.slice(5, 7))}/${Number(f.date.slice(8, 10))}</strong>
    <span>${f.tempMin.toFixed(0)}° / ${f.tempMax.toFixed(0)}°</span>
    <small>${f.precip > 0 ? `비 ${f.precip.toFixed(1)}mm` : '강수 없음'}</small>
    ${f.closed ? '<small class="weather-closed-tag">휴무</small>' : ''}
  </article>`).join('');
  const total = leading + forecast.length;
  const trailing = total % 7 ? 7 - (total % 7) : 0;
  const trailingCells = Array.from({ length: trailing }, () => '<div class="weather-cal-empty"></div>').join('');
  return `<div class="weather-calendar">${headCells}${emptyCells}${dayCells}${trailingCells}</div>`;
}

// 예측에 쓰인 회귀식은 "하루 총 매출액" 하나만 계산한다(상품별로 따로 예측하지 않음).
// 그래서 "무슨 약이 많이 팔릴까"는 같은 달(과거 모든 연도)에 실제로 가장 많이 팔렸던 상품을
// 과거 실적에서 뽑아 참고용으로 보여준다 — 이번 예측치가 그 상품들로만 구성된다는 뜻은 아니다.
function buildForecastProductMix(forecast) {
  const months = new Set(forecast.filter((f) => !f.closed).map((f) => f.date.slice(5, 7)));
  if (!months.size || !legacySales.length) return null;
  const rows = legacySales.filter((row) => months.has(row.sold_on.slice(5, 7)));
  if (!rows.length) return null;
  const byProduct = new Map();
  rows.forEach((row) => {
    const name = row.product_name_raw;
    const entry = byProduct.get(name) || { amount: 0, quantity: 0 };
    entry.amount += Number(row.amount || 0);
    entry.quantity += Number(row.quantity || 0);
    byProduct.set(name, entry);
  });
  const total = [...byProduct.values()].reduce((sum, v) => sum + v.amount, 0);
  if (total <= 0) return null;
  const top = [...byProduct.entries()]
    .map(([name, v]) => ({ name, ...v, share: (v.amount / total) * 100 }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 6);
  const monthLabel = [...months].map((m) => Number(m)).sort((a, b) => a - b).map((m) => `${m}월`).join('·');
  return { top, monthLabel, tick: [...months].some((m) => isTickSeason(Number(m))) };
}

function renderForecastProductMix(forecast) {
  const mix = buildForecastProductMix(forecast);
  if (!mix) return '';
  const rows = mix.top.map((item) => `<div class="forecast-mix-row">
    <span class="forecast-mix-name">${escapeText(item.name)}</span>
    <b><i style="width:${Math.max(4, item.share).toFixed(1)}%"></i></b>
    <strong>${item.share.toFixed(1)}%</strong>
  </div>`).join('');
  return `<div class="forecast-mix">
    <h4>과년도 ${mix.monthLabel}에 실제로 많이 팔렸던 상품${mix.tick ? ' (진드기 예방 성수기 포함)' : ''}</h4>
    <p class="forecast-mix-note">예측 매출액은 하루 합계 금액만 계산합니다. 아래는 과년도 ${mix.monthLabel} 실제 판매 데이터를 모두 합쳐서 매출 비중이 컸던 상품이며, 이번 예측이 반드시 이 상품들로 채워진다는 뜻은 아닙니다.</p>
    <div class="forecast-mix-rows">${rows}</div>
  </div>`;
}

function wonShort(v) {
  const n = Math.round(v);
  if (Math.abs(n) >= 10000) return `${(n / 10000).toLocaleString('ko-KR', { maximumFractionDigits: 1 })}만원`;
  return `${n.toLocaleString('ko-KR')}원`;
}

// 실적(실선)과 예측(점선+위아래 확률대)을 한 그래프로 이어 그린다. 예측은 확정이 아니라서
// 지평선(며칠 뒤인지)이 멀어질수록 불확실 범위가 넓어지게(√기간 비례) 표현한다.
function renderSalesTrendChart(extended, model) {
  const actualEnd = model.allDays.length; // 이 인덱스 전까지가 실제 영업 기록
  const historyDays = 30;
  const historyStart = Math.max(0, actualEnd - historyDays);
  const series = extended.slice(historyStart);
  const points = series.map((d, i) => {
    const globalIndex = historyStart + i;
    const isPredicted = globalIndex >= actualEnd;
    const horizon = isPredicted ? globalIndex - actualEnd + 1 : 0;
    const band = isPredicted && !d.closed ? model.rmse * Math.sqrt(horizon) : 0;
    return {
      date: d.date, amount: d.amount, closed: d.closed, isPredicted,
      upper: Math.max(0, d.amount + band), lower: Math.max(0, d.amount - band),
    };
  });

  const W = 820, H = 260, padL = 60, padR = 14, padT = 16, padB = 30;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const yMax = Math.max(...points.map((p) => p.upper), 10000) * 1.1;
  const x = (i) => padL + (i * plotW) / Math.max(points.length - 1, 1);
  const y = (v) => padT + plotH - (Math.min(v, yMax) / yMax) * plotH;

  const gridLines = [0, 0.25, 0.5, 0.75, 1].map((f) => {
    const v = yMax * f;
    return `<line x1="${padL}" y1="${y(v).toFixed(1)}" x2="${W - padR}" y2="${y(v).toFixed(1)}" class="trend-grid" />
      <text x="${padL - 8}" y="${(y(v) + 4).toFixed(1)}" class="trend-axis-label" text-anchor="end">${wonShort(v)}</text>`;
  }).join('');

  const actualPts = points.filter((p) => !p.isPredicted);
  const seamIndex = actualPts.length - 1;
  const predictedPts = points.slice(seamIndex); // 실적 마지막 점부터 이어서 그려 끊기지 않게 함

  const pathFor = (pts, offset, key) => pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${x(offset + i).toFixed(1)} ${y(p[key]).toFixed(1)}`).join(' ');
  const actualPath = pathFor(actualPts, 0, 'amount');
  const predictedPath = pathFor(predictedPts, seamIndex, 'amount');
  const upperPath = predictedPts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${x(seamIndex + i).toFixed(1)} ${y(p.upper).toFixed(1)}`).join(' ');
  const lowerPathRev = predictedPts.slice().reverse().map((p, i) => `L ${x(seamIndex + (predictedPts.length - 1 - i)).toFixed(1)} ${y(p.lower).toFixed(1)}`).join(' ');
  const bandPath = `${upperPath} ${lowerPathRev} Z`;

  const closedDots = points.map((p, i) => p.closed ? `<circle cx="${x(i).toFixed(1)}" cy="${y(0).toFixed(1)}" r="2.5" class="trend-closed-dot" />` : '').join('');
  const labelEvery = Math.ceil(points.length / 8);
  const xLabels = points.map((p, i) => (i % labelEvery === 0 || i === points.length - 1)
    ? `<text x="${x(i).toFixed(1)}" y="${H - 8}" class="trend-axis-label" text-anchor="middle">${Number(p.date.slice(5, 7))}/${Number(p.date.slice(8, 10))}</text>` : '').join('');
  const todayX = x(seamIndex).toFixed(1);

  return `<div class="sales-trend-chart">
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="실적과 예측 매출 추이">
      ${gridLines}
      <line x1="${todayX}" y1="${padT}" x2="${todayX}" y2="${padT + plotH}" class="trend-today-line" />
      <text x="${todayX}" y="${padT - 4}" class="trend-today-label" text-anchor="middle">실적 → 예측</text>
      <path d="${bandPath}" class="trend-band" />
      <path d="${actualPath}" class="trend-line-actual" />
      <path d="${predictedPath}" class="trend-line-predicted" />
      ${closedDots}
      ${xLabels}
    </svg>
    <div class="trend-legend">
      <span><i class="trend-swatch actual"></i>실적</span>
      <span><i class="trend-swatch predicted"></i>예측(점선)</span>
      <span><i class="trend-swatch band"></i>예측 불확실 범위</span>
      <span><i class="trend-swatch closed"></i>휴무일</span>
    </div>
  </div>`;
}

function renderWeatherView() {
  if (!weatherPopLoaded || !weatherForecastCache) {
    legacySalesChart.classList.add('weather-mode'); legacySalesChartAxis.hidden = true;
    legacySalesChart.innerHTML = '<p class="weather-empty">날씨·생활인구 데이터와 예보를 불러오는 중입니다...</p>';
    setTableHead(['안내'], 0);
    setRows([{ cells: ['불러오는 중...'] }], 0, null);
    legacySalesMonthSummary.hidden = true;
    ensureWeatherPopData().then(() => ensureForecastWeather()).then(() => {
      if (legacySalesView === 'weather') renderLegacySales();
    });
    return;
  }
  if (!weatherForecastCache.length) {
    legacySalesChart.classList.add('weather-mode'); legacySalesChartAxis.hidden = true;
    const message = document.createElement('p'); message.className = 'weather-empty';
    message.textContent = '날씨 예보를 불러오지 못했습니다. 연결 상태를 확인한 뒤 다시 시도해 주세요. 다른 매출 탭은 계속 이용할 수 있습니다.';
    const retry = document.createElement('button'); retry.type = 'button'; retry.className = 'login-button'; retry.textContent = '날씨 예보 다시 불러오기';
    retry.addEventListener('click', () => { weatherForecastCache = null; weatherForecastPromise = null; renderLegacySales(); });
    legacySalesChart.replaceChildren(message, retry);
    setTableHead(['안내'], 0); setRows([{ cells: ['예보 연결을 확인해 주세요.'] }], 0, null);
    legacySalesMonthSummary.hidden = true;
    return;
  }
  const model = buildWeatherModel();
  if (!model) {
    legacySalesChart.classList.add('weather-mode'); legacySalesChartAxis.hidden = true;
    legacySalesChart.innerHTML = '<p class="weather-empty">학습에 쓸 수 있는 매출·날씨 데이터가 30일 이상 겹치지 않습니다.</p>';
    setTableHead(['안내'], 0);
    setRows([{ cells: ['데이터 부족'] }], 0, null);
    legacySalesMonthSummary.hidden = true;
    return;
  }
  const { forecast, extended } = forecastWeatherSales(model);

  legacySalesChart.classList.add('weather-mode'); legacySalesChartAxis.hidden = true;
  legacySalesChart.innerHTML = `${renderWeatherCalendar(forecast)}${renderSalesTrendChart(extended, model)}${renderForecastProductMix(forecast)}`;

  setTableHead(['일자', '요일', '예상기온', '예상강수', '추정인구', '공휴일', '예측 매출액'], 6);
  setRows(forecast.map((f) => ({
    cls: f.meta.holiday ? 'is-holiday' : f.closed ? 'is-closed' : '',
    cells: [
      f.date, f.meta.weekday, `${f.temp.toFixed(1)}°C`, `${f.precip.toFixed(1)}mm`,
      f.pop == null ? '—' : `${Math.round(f.pop).toLocaleString('ko-KR')}명`,
      f.meta.holiday || '—', f.closed ? '휴무' : won(f.amount),
    ],
  })), 6, null);

  legacySalesMonthSummary.hidden = false;
  legacySalesMonthSummary.textContent = `과거 영업일 ${model.trainRows.length.toLocaleString('ko-KR')}일의 매출과 날씨·요일·계절·생활인구를 참고한 예상입니다. 실제 매출과 다를 수 있으니 참고용으로 확인하세요.`;
}

const legacySalesViewConfig = {
  daily: { title: '일별 매출 추이', legend: true },
  product: { title: '상품별 매출 비중 (상위 12)', legend: false },
  weekday: { title: '요일별 매출 패턴', legend: false },
  margin: { title: '상품별 평균 마진율 (낮은 순, 상위 12)', legend: false },
  recent3m: { title: '최근 3개월 매출 비교', legend: false },
  yoy: { title: '전년 동기 매출 비교', legend: false },
  weather: { title: '날씨·생활인구 기반 향후 14일 매출 예측', legend: false },
};

function renderLegacySales() {
  const keyword = legacySalesSearch.value.trim();
  const isForecast = legacySalesView === 'weather';
  legacySalesRows.closest('table').dataset.view = legacySalesView;
  document.querySelector('#legacySalesProfitNote').hidden = legacySalesView !== 'daily';
  legacySalesSearch.disabled = isForecast;
  legacySalesMonth.disabled = isForecast;
  document.querySelector('#legacySalesFilterHint').textContent = isForecast
    ? '예측은 오늘부터 14일간의 전체 상품 매출 기준입니다. 조회 월과 상품 검색은 적용되지 않습니다.'
    : '조회 월과 상품 검색이 표와 그래프에 함께 적용됩니다. 비교 탭은 선택한 월을 기준으로 비교합니다.';
  const monthRows = legacySales.filter((row) => row.sold_on.startsWith(selectedLegacySalesMonth));
  const filteredRows = monthRows.filter((row) => matchesKoreanText(row.product_name_raw, keyword));
  const config = legacySalesViewConfig[legacySalesView];
  legacySalesChartTitle.firstChild.textContent = config.title + ' ';
  legacySalesChartLegend.hidden = !config.legend;

  if (!filteredRows.length && legacySalesView !== 'recent3m' && legacySalesView !== 'yoy' && legacySalesView !== 'weather') {
    legacySalesMonthSummary.hidden = true;
    const headings = {
      daily: [['일자', '요일', '상품명', '수량', '판매단가', '매입단가', '매출액', '마진율', '수익'], 2],
      product: [['상품명', '건수', '수량', '매출액', '비중', '평균마진율'], 0],
      weekday: [['요일', '거래건수', '수량', '매출액', '건당 평균금액'], 3],
      margin: [['상품명', '매출액', '평균마진율'], 0],
    };
    setTableHead(...headings[legacySalesView]);
    document.querySelector('#legacySalesProfitNote').hidden = true;
    legacySalesEmpty.textContent = keyword ? '검색한 상품의 매출이 없습니다. 검색어를 지우거나 조회 월을 바꿔주세요.' : '해당 월의 매출 데이터가 없습니다.';
    setBarChart([]);
    legacySalesRows.replaceChildren();
    legacySalesEmpty.hidden = false;
    return;
  }
  legacySalesEmpty.hidden = true;
  const totalAmount = filteredRows.reduce((sum, row) => sum + Number(row.amount || 0), 0);
  legacySalesMonthSummary.hidden = false;
  legacySalesMonthSummary.textContent = `${selectedLegacySalesMonth} · ${filteredRows.length.toLocaleString('ko-KR')}건 · 매출액 ${won(totalAmount)}`;

  if (legacySalesView === 'product') renderProductView(filteredRows);
  else if (legacySalesView === 'weekday') renderWeekdayView(filteredRows);
  else if (legacySalesView === 'margin') renderMarginView(filteredRows);
  else if (legacySalesView === 'recent3m') renderRecent3mView();
  else if (legacySalesView === 'yoy') renderYoyView();
  else if (legacySalesView === 'weather') renderWeatherView();
  else renderDailyView(filteredRows);
}

legacySalesMonth.addEventListener('change', () => { selectedLegacySalesMonth = legacySalesMonth.value; renderLegacySales(); });
legacySalesSearch.addEventListener('input', renderLegacySales);
legacySalesViewTabs.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-view]');
  if (!button) return;
  legacySalesView = button.dataset.view;
  legacySalesViewTabs.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === button));
  legacySalesViewTabs.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
  renderLegacySales();
});

async function loadInventoryMovements() {
  const pageSize = 1000;
  let start = 0;
  const rows = [];
  while (true) {
    const response = await api('inventory_movements?select=product_id,moved_at,quantity&order=moved_at.asc', {
      headers: { Range: `${start}-${start + pageSize - 1}`, 'Range-Unit': 'items' }
    });
    if (!response.ok) throw new Error('재고 이동 기록을 불러오지 못했습니다.');
    const page = await response.json();
    rows.push(...page);
    if (page.length < pageSize) break;
    start += pageSize;
  }
  inventoryMovements = rows;
}

// product_costs.product_id가 기본키라 PostgREST가 배열이 아니라 객체 하나로 내려준다.
// 배열로 올 가능성도 함께 방어한다.
function getProductCost(product) {
  const pc = product.product_costs;
  return Array.isArray(pc) ? pc[0] : pc;
}

function getKoreanInitials(value = '') {
  const initials = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  return [...value].map((character) => {
    const offset = character.charCodeAt(0) - 0xac00;
    return offset >= 0 && offset < 11172 ? initials[Math.floor(offset / 588)] : character;
  }).join('');
}

function matchesProduct(product, keyword = '') {
  const query = keyword.trim().toLowerCase().replaceAll(' ', '');
  if (!query) return true;
  const searchable = `${product.name} ${product.code}`.toLowerCase().replaceAll(' ', '');
  const initials = getKoreanInitials(product.name).replaceAll(' ', '');
  return searchable.includes(query) || (/^[ㄱ-ㅎ]+$/.test(query) && initials.includes(query));
}

// 상품 검색과 같은 방식(초성 포함)으로 임의의 한글 텍스트를 검색어와 비교할 때 쓰는 공용 함수.
function matchesKoreanText(text, keyword = '') {
  const query = keyword.trim().toLowerCase().replaceAll(' ', '');
  if (!query) return true;
  const searchable = text.toLowerCase().replaceAll(' ', '');
  const initials = getKoreanInitials(text).replaceAll(' ', '');
  return searchable.includes(query) || (/^[ㄱ-ㅎ]+$/.test(query) && initials.includes(query));
}

function getRecentProducts() {
  try {
    const recentCodes = JSON.parse(localStorage.getItem(recentProductStorageKey) || '[]');
    return recentCodes.map((code) => products.find((product) => product.code === code)).filter(Boolean);
  } catch {
    return [];
  }
}

function rememberProduct(product) {
  const codes = [product.code, ...getRecentProducts().map((item) => item.code)].filter((code, index, list) => list.indexOf(code) === index).slice(0, 6);
  localStorage.setItem(recentProductStorageKey, JSON.stringify(codes));
}

function getSuggestedProducts(keyword = '') {
  const query = keyword.trim();
  if (!query) {
    const recent = getRecentProducts();
    const recentCodes = new Set(recent.map((product) => product.code));
    return [...recent, ...products.filter((product) => !recentCodes.has(product.code))].slice(0, 8);
  }
  return products.filter((product) => matchesProduct(product, query)).slice(0, 8);
}

function closeProductSuggestions() {
  activeSuggestionIndex = -1;
  saleProductSuggestions.hidden = true;
  saleProductSearch.setAttribute('aria-expanded', 'false');
  saleProductSearch.removeAttribute('aria-activedescendant');
}

const UNREGISTERED_PRODUCT_NOTICE = '등록되지 않은 상품입니다. 입고 관리에서 해당 상품명과 단가를 먼저 등록하고 사용해 주세요.';

function setSaleProductHint(text, isWarning = false) {
  saleProductHint.textContent = text;
  saleProductHint.classList.toggle('is-warning', Boolean(isWarning));
}

function syncSaleUnitCostButton() {
  if (!saleUnitCostEditButton) return;
  const isAdmin = currentProfile?.role === 'admin';
  const hasProduct = Boolean(saleProductValue.value);
  saleUnitCostEditButton.hidden = !isAdmin;
  saleUnitCostEditButton.disabled = !isAdmin || !hasProduct || saleUnitCostState.baseStatus === 'loading';
  saleUnitCostEditButton.textContent = saleUnitCostState.editing ? '수정 완료' : '원가 수정';
  saleUnitCostEditButton.classList.toggle('is-active', saleUnitCostState.editing);
}

function lockSaleUnitCostDisplay(cost, status = '', { modified = false } = {}) {
  if (!saleUnitCostInput) return;
  saleUnitCostState.editing = false;
  saleUnitCostInput.readOnly = true;
  saleUnitCostInput.setAttribute('aria-readonly', 'true');
  saleUnitCostInput.classList.remove('is-editing');
  saleUnitCostInput.classList.toggle('is-modified', Boolean(modified));
  if (cost != null && cost !== '' && Number.isFinite(Number(cost))) {
    saleUnitCostInput.value = `${Number(cost).toLocaleString('ko-KR')}원`;
    saleUnitCostInput.classList.remove('is-muted');
  } else if (status === 'loading') {
    saleUnitCostInput.value = '확인 중…';
    saleUnitCostInput.classList.add('is-muted');
  } else if (status === 'unregistered') {
    saleUnitCostInput.value = '미등록';
    saleUnitCostInput.classList.add('is-muted');
  } else {
    saleUnitCostInput.value = '—';
    saleUnitCostInput.classList.add('is-muted');
  }
  syncSaleUnitCostButton();
}

function setSaleUnitCost(cost, status = '') {
  const numeric = cost != null && cost !== '' && Number.isFinite(Number(cost)) ? Number(cost) : null;
  saleUnitCostState = {
    editing: false,
    baseCost: numeric,
    baseStatus: status,
    overrideCost: null,
    productCode: saleProductValue.value || ''
  };
  lockSaleUnitCostDisplay(numeric, status, { modified: false });
}

function startSaleUnitCostEdit() {
  if (currentProfile?.role !== 'admin' || !saleProductValue.value || !saleUnitCostInput) return;
  saleUnitCostState.editing = true;
  saleUnitCostInput.readOnly = false;
  saleUnitCostInput.setAttribute('aria-readonly', 'false');
  saleUnitCostInput.classList.remove('is-muted', 'is-modified');
  saleUnitCostInput.classList.add('is-editing');
  const currentVal = saleUnitCostState.overrideCost ?? saleUnitCostState.baseCost;
  saleUnitCostInput.value = currentVal != null ? String(currentVal) : '';
  syncSaleUnitCostButton();
  setSaleProductHint('원가를 입력한 뒤 "수정 완료"(또는 Enter)를 누르세요. 판매 등록 시 마진과 기준 원가에 함께 반영됩니다.');
  saleUnitCostInput.focus();
  saleUnitCostInput.select();
}

function cancelSaleUnitCostEdit() {
  if (!saleUnitCostState.editing) return;
  if (saleUnitCostState.overrideCost != null) {
    lockSaleUnitCostDisplay(saleUnitCostState.overrideCost, '', { modified: true });
  } else {
    lockSaleUnitCostDisplay(saleUnitCostState.baseCost, saleUnitCostState.baseStatus, { modified: false });
  }
}

function commitSaleUnitCostEdit() {
  if (!saleUnitCostState.editing || !saleUnitCostInput) return true;
  const parsed = parseUnitCostValue(saleUnitCostInput.value);
  if (parsed == null) {
    setSaleProductHint('원가는 0원 이상의 숫자로 입력해 주세요.', true);
    saleUnitCostInput.focus();
    saleUnitCostInput.select();
    return false;
  }
  if (saleUnitCostState.baseCost != null && parsed === Number(saleUnitCostState.baseCost)) {
    saleUnitCostState.overrideCost = null;
    lockSaleUnitCostDisplay(parsed, '', { modified: false });
    setSaleProductHint(`기존 원가(${parsed.toLocaleString('ko-KR')}원)를 그대로 사용합니다.`);
  } else {
    saleUnitCostState.overrideCost = parsed;
    lockSaleUnitCostDisplay(parsed, '', { modified: true });
    setSaleProductHint(`원가를 ${parsed.toLocaleString('ko-KR')}원으로 변경했습니다. 판매 등록 시 이번 판매 마진과 기준 원가에 함께 반영됩니다.`);
  }
  return true;
}

if (saleUnitCostEditButton) {
  saleUnitCostEditButton.addEventListener('click', () => {
    if (saleUnitCostState.editing) commitSaleUnitCostEdit();
    else startSaleUnitCostEdit();
  });
}

if (saleUnitCostInput) {
  saleUnitCostInput.addEventListener('keydown', (event) => {
    if (!saleUnitCostState.editing) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      if (commitSaleUnitCostEdit()) document.querySelector('#addSaleItem').focus();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      cancelSaleUnitCostEdit();
    }
  });
}

async function loadSaleUnitCost(product) {
  if (!product) { setSaleUnitCost(null); return; }
  const knownCost = getProductCost(product)?.purchase_price;
  if (knownCost != null && Number.isFinite(Number(knownCost))) {
    setSaleUnitCost(knownCost);
    return;
  }
  if (currentProfile?.role !== 'admin') {
    setSaleUnitCost(null);
    return;
  }
  setSaleUnitCost(null, 'loading');
  try {
    const rows = await apiAll(`purchase_items?select=unit_cost&product_id=eq.${product.id}&order=id.desc&limit=1`);
    if (saleProductValue.value !== product.code) return;
    if (rows[0]?.unit_cost != null && Number.isFinite(Number(rows[0].unit_cost))) {
      setSaleUnitCost(rows[0].unit_cost);
    } else {
      setSaleUnitCost(null, 'unregistered');
    }
  } catch {
    if (saleProductValue.value === product.code) setSaleUnitCost(null, 'unregistered');
  }
}

function selectSaleProduct(product) {
  saleProductValue.value = product.code;
  saleProductSearch.value = product.name;
  const hasPrice = Number(product.sale_price) > 0;
  const listPrice = getProductCost(product)?.list_price;
  const stockText = `현재 재고 ${product.product_stock?.[0]?.quantity ?? '—'}개`;
  if (hasPrice) {
    document.querySelector('#salePrice').value = product.sale_price;
    setSaleProductHint(`${product.code} · ${Number(product.sale_price).toLocaleString('ko-KR')}원 · ${stockText}`);
  } else if (listPrice != null) {
    document.querySelector('#salePrice').value = listPrice;
    setSaleProductHint(`${product.code} · 공항가격 ${Number(listPrice).toLocaleString('ko-KR')}원을 제안가격으로 채웠습니다. 다르면 고쳐서 입력하세요. · ${stockText}`);
  } else {
    document.querySelector('#salePrice').value = '';
    setSaleProductHint(`${product.code} · 판매가가 등록되어 있지 않습니다. 판매가를 입력해 주세요. · ${stockText}`);
  }
  loadSaleUnitCost(product);
  closeProductSuggestions();
  document.querySelector('#saleQuantity').focus();
  document.querySelector('#saleQuantity').select();
}

function createGoPurchasesButton() {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'suggestion-go-purchase';
  button.textContent = '입고 관리로 이동해 상품·단가 등록하기';
  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('click', () => {
    closeProductSuggestions();
    document.querySelector('.sidebar .nav-button[data-view="purchases"]')?.click();
    document.querySelector('#purchaseProductSearch')?.focus();
  });
  return button;
}

function renderProductSuggestions(keyword = '') {
  const suggested = getSuggestedProducts(keyword);
  activeSuggestionIndex = -1;
  saleProductSuggestions.replaceChildren();
  saleProductSearch.setAttribute('aria-expanded', 'true');

  if (!suggested.length) {
    const empty = document.createElement('p');
    empty.className = 'suggestion-empty';
    empty.textContent = '일치하는 상품이 없습니다. 등록되지 않은 상품은 입고 관리에서 해당 상품명과 단가를 먼저 등록하고 사용해 주세요.';
    if (currentProfile?.role === 'admin') {
      saleProductSuggestions.append(empty, createGoPurchasesButton(), createQuickAddOpenButton());
    } else {
      saleProductSuggestions.append(empty, createQuickAddOpenButton());
    }
    saleProductSuggestions.hidden = false;
    if (keyword.trim()) setSaleProductHint(UNREGISTERED_PRODUCT_NOTICE, true);
    return;
  }

  suggested.forEach((product, index) => {
    const option = document.createElement('button');
    option.type = 'button';
    option.className = 'product-suggestion';
    option.id = `sale-product-option-${index}`;
    option.setAttribute('role', 'option');
    option.innerHTML = '<span><b></b><small></small></span><em></em>';
    option.querySelector('b').textContent = product.name;
    option.querySelector('small').textContent = `${product.code} · 재고 ${product.product_stock?.[0]?.quantity ?? '—'}개`;
    option.querySelector('em').textContent = `${Number(product.sale_price).toLocaleString('ko-KR')}원`;
    option.addEventListener('mousedown', (event) => event.preventDefault());
    option.addEventListener('click', () => selectSaleProduct(product));
    saleProductSuggestions.append(option);
  });
  saleProductSuggestions.append(createQuickAddOpenButton());
  saleProductSuggestions.hidden = false;
  setSaleProductHint(keyword.trim() ? `${suggested.length}개 상품을 찾았습니다. ↑↓와 Enter로도 선택할 수 있습니다.` : '최근 선택 상품과 추천 상품입니다. 상품명·코드·초성으로 찾을 수 있습니다.');
}

function moveSuggestion(step) {
  const options = [...saleProductSuggestions.querySelectorAll('.product-suggestion')];
  if (!options.length) return;
  activeSuggestionIndex = activeSuggestionIndex < 0 ? (step > 0 ? 0 : options.length - 1) : (activeSuggestionIndex + step + options.length) % options.length;
  options.forEach((option, index) => option.classList.toggle('active', index === activeSuggestionIndex));
  const activeOption = options[activeSuggestionIndex];
  saleProductSearch.setAttribute('aria-activedescendant', activeOption.id);
  activeOption.scrollIntoView({ block: 'nearest' });
}

// ---------- 판매 중 [+ 새 상품 등록] ----------
const productQuickAdd = document.querySelector('#productQuickAdd');
const quickAddName = document.querySelector('#quickAddName');
const quickAddPrice = document.querySelector('#quickAddPrice');
const quickAddCategories = document.querySelector('#quickAddCategories');
const quickAddSimilar = document.querySelector('#quickAddSimilar');
const quickAddMessage = document.querySelector('#quickAddMessage');
const quickAddSubmit = document.querySelector('#quickAddSubmit');
const QUICK_ADD_CATEGORIES = ['사료', '용품', '간식'];
let quickAddCategory = '';
let quickAddDuplicateFromServer = '';

function normalizeProductName(text) { return String(text || '').toLowerCase().replace(/\s+/g, ''); }

function createQuickAddOpenButton() {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'quick-add-open';
  button.textContent = '+ 새 상품 등록';
  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('click', () => openProductQuickAdd(saleProductSearch.value.trim()));
  return button;
}

function findQuickAddMatches(name) {
  const key = normalizeProductName(name);
  if (!key) return { exact: null, similar: [] };
  const exact = products.find((product) => normalizeProductName(product.name) === key) || null;
  const similar = products.filter((product) => product !== exact && normalizeProductName(product.name).includes(key)).slice(0, 3);
  return { exact, similar };
}

function updateQuickAddState() {
  const name = quickAddName.value.trim();
  const { exact, similar } = findQuickAddMatches(name);
  const duplicate = Boolean(exact) || Boolean(name && normalizeProductName(name) === quickAddDuplicateFromServer);
  quickAddSimilar.replaceChildren();
  const list = exact ? [exact] : similar;
  if (duplicate || list.length) {
    const title = document.createElement('p');
    title.className = 'quick-add-note';
    title.textContent = duplicate ? '이미 등록된 상품입니다. 아래에서 골라 주세요.' : '비슷한 이름의 상품이 이미 있어요. 같은 상품이면 눌러서 고르세요.';
    quickAddSimilar.append(title);
    list.forEach((product) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'product-suggestion quick-add-similar-card';
      card.innerHTML = '<span><b></b><small></small></span><em></em>';
      card.querySelector('b').textContent = product.name;
      card.querySelector('small').textContent = `${product.code} · 재고 ${product.product_stock?.[0]?.quantity ?? '—'}개`;
      card.querySelector('em').textContent = `${Number(product.sale_price).toLocaleString('ko-KR')}원`;
      card.addEventListener('click', () => { closeProductQuickAdd(); selectSaleProduct(product); });
      quickAddSimilar.append(card);
    });
  }
  const priceText = quickAddPrice.value.trim();
  const price = Number(priceText);
  const priceOk = priceText !== '' && Number.isFinite(price) && price >= 0;
  quickAddSubmit.disabled = !(name && QUICK_ADD_CATEGORIES.includes(quickAddCategory) && priceOk && !duplicate);
  if (duplicate) quickAddMessage.textContent = '';
  else quickAddMessage.textContent = !name ? '상품 이름을 입력해 주세요.' : !quickAddCategory ? '종류(사료·용품·간식)를 골라 주세요.' : !priceOk ? '가격을 숫자로 입력해 주세요.' : '';
}

function renderQuickAddCategories() {
  quickAddCategories.replaceChildren(...QUICK_ADD_CATEGORIES.map((label) => {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'msg-choice'; button.textContent = label; button.dataset.value = label;
    button.setAttribute('aria-pressed', String(quickAddCategory === label));
    button.addEventListener('click', () => { quickAddCategory = label; renderQuickAddCategories(); updateQuickAddState(); });
    return button;
  }));
}

function openProductQuickAdd(prefill = '') {
  closeProductSuggestions();
  quickAddName.value = prefill;
  quickAddPrice.value = '';
  quickAddCategory = '';
  quickAddDuplicateFromServer = '';
  renderQuickAddCategories();
  productQuickAdd.hidden = false;
  updateQuickAddState();
  productQuickAdd.scrollIntoView({ block: 'nearest' });
  (prefill ? quickAddCategories.querySelector('button') : quickAddName).focus({ preventScroll: true });
}

function closeProductQuickAdd() {
  productQuickAdd.hidden = true;
  quickAddDuplicateFromServer = '';
  quickAddSimilar.replaceChildren();
}

quickAddName.addEventListener('input', () => { quickAddDuplicateFromServer = ''; updateQuickAddState(); });
quickAddPrice.addEventListener('input', updateQuickAddState);
document.querySelector('#quickAddCancel').addEventListener('click', () => { closeProductQuickAdd(); saleProductSearch.focus(); });
quickAddSubmit.addEventListener('click', async () => {
  if (quickAddSubmit.disabled) return;
  const name = quickAddName.value.trim();
  const price = Number(quickAddPrice.value);
  const release = lockSubmission('#productQuickAdd', quickAddSubmit, '등록 중…');
  let created = null;
  try {
    const response = await fetch(`${config.supabaseUrl}/rest/v1/rpc/rpc_create_product`, {
      method: 'POST',
      headers: { apikey: config.supabasePublishableKey, Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_name: name, p_category: quickAddCategory, p_price: price })
    });
    if (!response.ok) {
      let body = null;
      try { body = await response.json(); } catch { body = null; }
      if (response.status === 409 || body?.code === '23505') { quickAddDuplicateFromServer = normalizeProductName(name); throw new Error('DUPLICATE'); }
      throw new Error([401, 403].includes(response.status) ? '상품을 등록할 권한이 없습니다. 로그인 상태를 확인해 주세요.' : '상품을 등록하지 못했습니다. 잠시 뒤 다시 눌러 주세요.');
    }
    const newId = Number(await response.json());
    try { await refreshProductsAfterSale(); } catch { /* 아래에서 안내 */ }
    created = products.find((product) => Number(product.id) === newId) || products.find((product) => normalizeProductName(product.name) === normalizeProductName(name)) || null;
    if (!created) throw new Error('상품은 등록되었습니다. 상품 검색에서 이름을 다시 찾아 주세요.');
  } catch (error) {
    release();
    updateQuickAddState();
    if (error.message === 'DUPLICATE') quickAddMessage.textContent = '';
    else quickAddMessage.textContent = error instanceof TypeError ? '연결이 끊겼습니다. 인터넷을 확인하고 다시 눌러 주세요.' : error.message;
    return;
  }
  release();
  closeProductQuickAdd();
  selectSaleProduct(created);
  document.querySelector('#saleMessage').textContent = `새 상품 "${created.name}"을(를) 등록했습니다. 수량을 확인하고 판매 목록에 담으세요.`;
});

function closeSalePetSuggestions() {
  activeSalePetSuggestionIndex = -1;
  salePetSuggestions.hidden = true;
  salePetSearch.setAttribute('aria-expanded', 'false');
  salePetSearch.removeAttribute('aria-activedescendant');
}

function selectSalePet(label) {
  salePetSearch.value = label;
  closeSalePetSuggestions();
  syncSalePetTarget();
}

// ---------- 고객·반려동물 화면의 "오늘 판매" 구역 ----------
const petSalePanel = document.querySelector('#petSalePanel');
const petSaleTarget = document.querySelector('#petSaleTarget');
const petSaleNoPetButton = document.querySelector('#petSaleNoPetButton');
const salePetField = document.querySelector('.sale-pet-field');
const saleCustomer = document.querySelector('#saleCustomer');
let salePanelMode = null; // 'pet'(반려동물 상세에서) | 'nopet'(반려동물 없이 판매) | null(닫힘)

// 판매 대상 반려동물을 지정(label이 비면 해제). 표시·구매 이력·동의 칸은 기존 함수가 갱신한다.
function applySalePet(label) {
  salePetSearch.value = label;
  closeSalePetSuggestions();
  syncSalePetTarget();
  renderSalePanelTarget();
}

function renderSalePanelTarget() {
  if (!petSalePanel) return;
  const label = salePetSearch.value.trim();
  const petId = label ? salePetDirectory.get(label) : null;
  petSaleTarget.textContent = salePanelMode === 'nopet' ? '반려동물 없이 판매합니다.' : petId ? `판매 대상: ${label}` : '판매 대상 반려동물을 고르거나, 없으면 비워 두세요.';
  salePetField.hidden = salePanelMode === 'nopet';
}

// 손님 이름·전화 칸은 판매 대상 반려동물이 없을 때만 보인다.
function refreshSaleCustomerVisibility() {
  if (!saleCustomer) return;
  const label = salePetSearch.value.trim();
  const hasPet = Boolean(label && salePetDirectory.get(label));
  const show = salePanelMode !== null && !hasPet;
  saleCustomer.hidden = !show;
  if (!show) resetSaleCustomer();
}

// 담은 상품 이름으로 진료기록을 자동으로 채운다(직접 고친 뒤에는 건드리지 않는다).
function syncSaleVisitAuto() {
  if (!saleVisitRecord || saleVisitManual) return;
  saleVisitRecord.value = salePanelMode === 'pet' ? [...new Set(saleItems.map((item) => item.name))].join(', ').slice(0, 200) : '';
}

function resetSaleVisit() {
  saleVisitManual = false;
  saleVisitRecord.value = ''; saleVisitDetail.value = '';
  saleVisitRetry.hidden = true; saleVisitRetryDate = null;
}

function clearSaleCartState() {
  saleItems = [];
  saleDue.clear();
  saleDueNotes.clear();
  saleDueOpenCustom.clear();
  resetSaleAd();
  lastSaleAttempt = null;
}

function showSalePanel(mode) {
  salePanelMode = mode;
  petSalePanel.hidden = false;
  saleVisitBox.hidden = mode !== 'pet';
  document.querySelector('#submitSale').textContent = mode === 'pet' ? '저장하기' : '판매 등록';
  if (mode !== 'pet') { saleVisitPetId = null; resetSaleVisit(); }
  renderSalePanelTarget();
  refreshSaleCustomerVisibility();
  renderSale();
}

function closeSalePanel() {
  salePanelMode = null;
  petSalePanel.hidden = true;
  saleVisitBox.hidden = true;
  saleVisitPetId = null; resetSaleVisit();
  clearSaleCartState();
  document.querySelector('#submitSale').textContent = '판매 등록';
  document.querySelector('#saleMessage').textContent = '상품을 선택해 판매 목록에 담으세요.';
  applySalePet('');
  refreshSaleCustomerVisibility();
  renderSale();
}

async function openSalePanelForPet(petId, detail) {
  if (!salePetDirectory.size) await loadSalePetOptions();
  let label = [...salePetDirectory].find(([, id]) => id === petId)?.[0];
  if (!label) {
    // 방금 등록한 아이처럼 목록에 아직 없으면 상세 정보로 이름표를 만든다.
    const base = `${detail.pet_name} (${detail.owner_name || '보호자미상'})`;
    label = salePetDirectory.has(base) ? `${base} #${petId}` : base;
    salePetDirectory.set(label, petId);
  }
  if (petId !== selectedPetId) return; // 기다리는 사이 다른 아이로 바뀌었으면 이전 요청은 버린다
  const switchedPet = saleVisitPetId !== null && saleVisitPetId !== petId;
  const switchedFromNoPet = salePanelMode === 'nopet';
  const hadOtherItems = (switchedPet || switchedFromNoPet) && saleItems.length > 0;
  if (hadOtherItems) clearSaleCartState();
  if (saleVisitPetId !== petId) { saleVisitPetId = petId; resetSaleVisit(); } // 다른 아이로 바뀌면 진료기록 칸을 비운다
  showSalePanel('pet');
  applySalePet(label);
  if (hadOtherItems) {
    document.querySelector('#saleMessage').textContent = '다른 반려동물로 전환해 이전 판매 목록을 비웠습니다. 새 상품을 담아 주세요.';
  }
}

function openSalePanelNoPet() {
  petDetailRequestVersion += 1;
  selectedPetId = null;
  petDetailPanel.hidden = true;
  petSearchMessage.textContent = '';
  const hadPetItems = salePanelMode === 'pet' && saleItems.length > 0;
  if (hadPetItems) clearSaleCartState();
  showSalePanel('nopet');
  applySalePet('');
  if (hadPetItems) {
    document.querySelector('#saleMessage').textContent = '반려동물 없이 판매를 시작해 이전 판매 목록을 비웠습니다.';
  }
  petSalePanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  saleProductSearch.focus({ preventScroll: true });
}

// ---------- 손님 이름·전화(선택): 기존 보호자 찾기는 반려동물 등록 창과 같은 함수를 쓴다 ----------
const saleCustomerName = document.querySelector('#saleCustomerName');
const saleCustomerPhone = document.querySelector('#saleCustomerPhone');
const saleCustomerMatches = document.querySelector('#saleCustomerMatches');
const saleCustomerPicked = document.querySelector('#saleCustomerPicked');
let saleCustomerOwner = null; // 목록에서 고른 기존 보호자 { id, name }

function renderSaleCustomerHints() {
  saleCustomerMatches.replaceChildren(); saleCustomerMatches.hidden = true;
  saleCustomerPicked.replaceChildren(); saleCustomerPicked.hidden = Boolean(!saleCustomerOwner);
  saleCustomerName.readOnly = Boolean(saleCustomerOwner);
  saleCustomerPhone.closest('div').hidden = Boolean(saleCustomerOwner);
  if (saleCustomerOwner) {
    const owner = ownerDirectory ? ownerDirectory.find((item) => item.id === saleCustomerOwner.id) : null;
    const text = document.createElement('span');
    text.textContent = `✓ ${saleCustomerOwner.name} 손님으로 기록합니다${owner ? ` (${PetReg.ownerSummary(owner)})` : ''}`;
    const change = document.createElement('button'); change.type = 'button'; change.className = 'pet-owner-change'; change.textContent = '다른 손님으로 바꾸기';
    change.addEventListener('click', () => { saleCustomerOwner = null; renderSaleCustomerHints(); saleCustomerName.focus(); });
    saleCustomerPicked.append(text, change);
    return;
  }
  if (!ownerDirectory) return;
  const matches = PetReg.findOwners(ownerDirectory, saleCustomerName.value, saleCustomerPhone.value);
  if (!matches.length) return;
  const title = document.createElement('p');
  title.className = 'pet-owner-matches-title';
  title.textContent = matches.some((owner) => owner.exactName) ? '같은 이름의 손님이 이미 있습니다. 같은 분이면 눌러서 고르세요.' : '비슷한 이름의 손님이 있습니다. 같은 분이면 눌러서 고르세요.';
  saleCustomerMatches.append(title);
  matches.forEach((owner) => {
    const card = document.createElement('button');
    card.type = 'button'; card.className = 'pet-owner-card';
    const name = document.createElement('b'); name.textContent = owner.name;
    const info = document.createElement('span'); info.textContent = PetReg.ownerSummary(owner);
    const action = document.createElement('em'); action.textContent = owner.samePhone ? '전화번호가 같습니다 · 이 손님으로 고르기' : '이 손님으로 고르기';
    card.append(name, info, action);
    card.addEventListener('click', () => { saleCustomerOwner = { id: owner.id, name: owner.name }; saleCustomerName.value = owner.name; saleCustomerPhone.value = ''; renderSaleCustomerHints(); });
    saleCustomerMatches.append(card);
  });
  saleCustomerMatches.hidden = false;
}

function resetSaleCustomer() {
  saleCustomerOwner = null;
  saleCustomerName.value = ''; saleCustomerPhone.value = '';
  saleCustomer.open = false;
  renderSaleCustomerHints();
}

// 판매 저장 직전에 입력값을 모아 둔다. 칸이 안 보이거나 비어 있으면 null.
function collectSaleCustomer() {
  if (saleCustomer.hidden) return null;
  if (saleCustomerOwner) return { p_owner_id: saleCustomerOwner.id };
  const name = saleCustomerName.value.trim();
  if (!name) return null;
  const phone = saleCustomerPhone.value.trim();
  return { p_owner_name: name, p_phone: phone || null };
}

async function attachSaleCustomer(saleId, customer) {
  try {
    const response = await api('rpc/rpc_attach_sale_customer', { method: 'POST', body: JSON.stringify({ p_sale_id: saleId, p_owner_id: null, p_owner_name: null, p_phone: null, ...customer }) });
    if (!response.ok) return false;
    ownerDirectory = null;
    return true;
  } catch { return false; }
}

saleCustomer.addEventListener('toggle', () => { if (saleCustomer.open && !ownerDirectory) loadOwnerDirectory().then(renderSaleCustomerHints).catch(() => {}); });
[saleCustomerName, saleCustomerPhone].forEach((input) => input.addEventListener('input', renderSaleCustomerHints));
petSaleNoPetButton.addEventListener('click', openSalePanelNoPet);
document.querySelector('#petSaleClose').addEventListener('click', closeSalePanel);

function renderSalePetSuggestions(keyword = '') {
  const labels = [...salePetDirectory.keys()].sort((a, b) => a.localeCompare(b, 'ko'));
  const matched = (keyword.trim() ? labels.filter((label) => matchesKoreanText(label, keyword)) : labels).slice(0, 8);
  activeSalePetSuggestionIndex = -1;
  salePetSuggestions.replaceChildren();
  salePetSearch.setAttribute('aria-expanded', 'true');

  if (!matched.length) {
    const empty = document.createElement('p');
    empty.className = 'suggestion-empty';
    empty.textContent = '일치하는 반려동물이 없습니다. 이름이나 초성을 다시 입력하거나 신규 등록하세요.';
    salePetSuggestions.append(empty);
    salePetSuggestions.hidden = false;
    return;
  }

  matched.forEach((label, index) => {
    const option = document.createElement('button');
    option.type = 'button';
    option.className = 'product-suggestion';
    option.id = `sale-pet-option-${index}`;
    option.setAttribute('role', 'option');
    option.textContent = label;
    option.addEventListener('mousedown', (event) => event.preventDefault());
    option.addEventListener('click', () => selectSalePet(label));
    salePetSuggestions.append(option);
  });
  salePetSuggestions.hidden = false;
}

function moveSalePetSuggestion(step) {
  const options = [...salePetSuggestions.querySelectorAll('.product-suggestion')];
  if (!options.length) return;
  activeSalePetSuggestionIndex = activeSalePetSuggestionIndex < 0 ? (step > 0 ? 0 : options.length - 1) : (activeSalePetSuggestionIndex + step + options.length) % options.length;
  options.forEach((option, index) => option.classList.toggle('active', index === activeSalePetSuggestionIndex));
  const activeOption = options[activeSalePetSuggestionIndex];
  salePetSearch.setAttribute('aria-activedescendant', activeOption.id);
  activeOption.scrollIntoView({ block: 'nearest' });
}

function setDashboardValue(index, value, detail) {
  const cards = document.querySelectorAll('.summary-card');
  if (!cards[index]) return;
  cards[index].querySelector('strong').textContent = value;
  cards[index].querySelector('span').textContent = detail;
}

// 대시보드 알림은 외부 기사를 브라우저에서 직접 긁지 않고, 배포 때 확인한 공식 발표 목록만 읽는다.
// 파일 내려받기와 허가되지 않은 외부 도메인은 뉴스 링크가 될 수 없다.
const SAFE_NEWS_ORIGINS = new Set([
  'https://www.mafra.go.kr', 'https://news.seoul.go.kr', 'https://www.koreadognews.co.kr', 'https://www.dailyvet.co.kr',
  'https://kvma.or.kr'
]);
const NEWS_SECTION_ORDER = ['policy', 'info'];
const NEWS_SECTION_LABEL = { policy: '정책·복지 공지', info: '국내 반려동물·수의학 새 글' };
function safeNewsUrl(value) {
  try {
    const url = new URL(value);
    const path = url.pathname.toLowerCase();
    if (!SAFE_NEWS_ORIGINS.has(url.origin)) return null;
    if (/(download|export|\.csv$|\.xlsx?$|\.pdf$|\.zip$)/.test(path)) return null;
    return url.href;
  } catch { return null; }
}

function renderDashboardNews(items) {
  const list = document.querySelector('#dashboardNewsList');
  if (!list) return;
  list.replaceChildren();
  if (!Array.isArray(items) || !items.length) {
    list.innerHTML = '<p class="empty-message">원문 링크를 안전하게 확인하는 중입니다. 확인 전에는 외부 링크를 표시하지 않습니다.</p>';
    return;
  }
  NEWS_SECTION_ORDER.forEach((section) => {
    const sectionItems = items.filter((item) => item.section === section);
    if (!sectionItems.length) return;
    const group = document.createElement('section');
    group.className = 'dashboard-news-group';
    const heading = document.createElement('h3'); heading.textContent = NEWS_SECTION_LABEL[section];
    group.append(heading);
    sectionItems.forEach((item) => {
    const safeUrl = safeNewsUrl(item?.url);
    if (!item?.title || !safeUrl || !item?.source || !item?.date) return;
    const article = document.createElement('article');
    article.className = 'dashboard-news-item';
    const meta = document.createElement('div');
    meta.className = 'dashboard-news-meta';
    const tag = document.createElement('span'); tag.className = `news-tag ${item.category || 'notice'}`; tag.textContent = item.categoryLabel || '알림';
    const source = document.createElement('span'); source.textContent = item.source;
    const date = document.createElement('time'); date.dateTime = item.date; date.textContent = item.date.replaceAll('-', '.');
    meta.append(tag, source, date);
    const link = document.createElement('a');
    link.href = safeUrl; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = item.title;
    link.setAttribute('aria-label', `${item.title} 원문 열기`);
    const summary = document.createElement('p'); summary.className = 'dashboard-news-summary'; summary.textContent = item.summaryKo || '';
    article.append(meta, link, summary);
    group.append(article);
  });
    if (group.querySelector('.dashboard-news-item')) list.append(group);
  });
  const renderedCount = list.querySelectorAll('.dashboard-news-item').length;
  list.classList.toggle('show-all-news-items', renderedCount > 0 && renderedCount <= 5);
  if (!list.childElementCount) list.innerHTML = '<p class="empty-message">원문 링크를 안전하게 확인하는 중입니다. 확인 전에는 외부 링크를 표시하지 않습니다.</p>';
}

async function loadDashboardNews() {
  if (dashboardNewsLoaded) return;
  dashboardNewsLoaded = true;
  try {
    const response = await fetch('data/dashboard-news.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error('news unavailable');
    const payload = await response.json();
    // 오래된 정책자료는 숨기되, 신청 기한이 남은 복지정책은 기한까지 유지한다.
    const freshSince = new Date();
    freshSince.setDate(freshSince.getDate() - 180);
    const freshDate = freshSince.toISOString().slice(0, 10);
    const items = (Array.isArray(payload.items) ? payload.items : [])
      .filter((item) => (item?.date >= freshDate || item?.expiresOn >= getLocalDate()) && (!item.expiresOn || item.expiresOn >= getLocalDate()));
    renderDashboardNews(items);
    const note = document.querySelector('#dashboardNewsNote');
    document.querySelector('#dashboardNews').hidden = false;
    if (note && payload.updatedAt) note.textContent = `정책·복지 3 · 국내 반려동물·수의학 새 글 2 · 최근 확인 ${payload.updatedAt.replaceAll('-', '.')} · 파일 내려받기·미확인 링크는 표시하지 않습니다.`;
  } catch {
    dashboardNewsLoaded = false;
    renderDashboardNews([]);
  }
}

function formatWeatherDate(value) {
  const [year, month, day] = value.split('-').map(Number);
  const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
  return `${month}/${day} (${weekdays[new Date(Date.UTC(year, month - 1, day)).getUTCDay()]})`;
}

function weatherIcon(weatherCode, precipitation) {
  if (Number(precipitation) > 0 || [51, 53, 55, 61, 63, 65, 80, 81, 82].includes(Number(weatherCode))) return '🌧️';
  if ([71, 73, 75, 77, 85, 86].includes(Number(weatherCode))) return '❄️';
  if (weatherCode === undefined || weatherCode === null) return '🌤️';
  if (Number(weatherCode) <= 1) return '☀️';
  if (Number(weatherCode) <= 3) return '⛅';
  return '☁️';
}

async function loadSeoulForecast() {
  const query = new URLSearchParams({
    latitude: '37.5665', longitude: '126.9780', timezone: 'Asia/Seoul', forecast_days: '7',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max'
  });
  const response = await fetch(`https://api.open-meteo.com/v1/forecast?${query}`);
  if (!response.ok) throw new Error('서울 날씨 예보를 불러오지 못했습니다.');
  const { daily } = await response.json();
  if (!daily?.time) throw new Error('서울 날씨 예보 형식이 올바르지 않습니다.');
  return daily.time.map((date, index) => ({
    date,
    weatherCode: daily.weather_code[index],
    tempMax: daily.temperature_2m_max[index],
    tempMin: daily.temperature_2m_min[index],
    precipitation: daily.precipitation_sum[index],
    precipitationProbability: daily.precipitation_probability_max[index]
  }));
}

function buildWeatherEstimate(sales, saleItems, weather, forecast) {
  if (!forecast?.length) return [];
  const saleDates = new Map(sales.map((sale) => [sale.id, sale.sold_at.slice(0, 10)]));
  const categoryByProduct = new Map(products.map((product) => [product.id, product.product_categories?.name || '기타']));
  const dailyUnits = new Map();
  saleItems.forEach((item) => {
    const date = saleDates.get(item.sale_id);
    const category = categoryByProduct.get(item.product_id) || '기타';
    if (!date) return;
    const day = dailyUnits.get(date) || {};
    day[category] = (day[category] || 0) + Number(item.quantity);
    dailyUnits.set(date, day);
  });

  const signals = [
    { key: 'hot', forecastDays: forecast.filter((day) => Number(day.tempMax) >= 28), condition: (day) => Number(day.temp_max) >= 28, categories: ['외부 기생충 예방약', '내·외부 기생충 예방약', '심장사상충 예방약'], label: '고온' },
    { key: 'rain', forecastDays: forecast.filter((day) => Number(day.precipitation) >= 15), condition: (day) => Number(day.precipitation_mm) >= 15, categories: ['약용 샴푸', '피부 외용제'], label: '강한 비' }
  ];

  return signals.map((signal) => {
    if (!signal.forecastDays.length) return null;
    const matchingDays = weather.filter((day) => signal.condition(day));
    const otherDays = weather.filter((day) => !signal.condition(day));
    const unitsForDay = (date) => Object.entries(dailyUnits.get(date) || {})
      .filter(([category]) => signal.categories.includes(category))
      .reduce((sum, [, quantity]) => sum + quantity, 0);
    const average = (days) => days.length ? days.reduce((sum, day) => sum + unitsForDay(day.date), 0) / days.length : 0;
    const extraPerDay = Math.max(0, average(matchingDays) - average(otherDays));
    const estimatedUnits = Math.round(extraPerDay * signal.forecastDays.length);
    return { ...signal, estimatedUnits, evidenceDays: matchingDays.length };
  }).filter(Boolean);
}

function buildWeatherOutlook(sales, saleItems, weather, forecast, errorMessage = '') {
  const estimates = buildWeatherEstimate(sales, saleItems, weather, forecast);
  const forecastCards = forecast === null
    ? '<p class="weather-empty">서울 예보를 불러오는 중입니다.</p>'
    : forecast?.length
      ? forecast.map((day) => `<article class="weather-day forecast"><span class="weather-icon">${weatherIcon(day.weatherCode, day.precipitation)}</span><strong>${formatWeatherDate(day.date)}</strong><span>${Number(day.tempMin).toFixed(0)}° / ${Number(day.tempMax).toFixed(0)}°</span><small>${Number(day.precipitation) > 0 ? `비 ${Number(day.precipitation).toFixed(1)}mm` : '강수 없음'}${day.precipitationProbability ? ` · ${day.precipitationProbability}%` : ''}</small></article>`).join('')
      : `<p class="weather-empty">${errorMessage || '서울 예보를 표시할 수 없습니다.'}</p>`;
  const estimateText = estimates.length
    ? estimates.map((signal) => `<li><b>${signal.label} ${signal.forecastDays.length}일</b> · ${signal.categories.join('·')} 예상 추가 수요 ${signal.estimatedUnits.toLocaleString('ko-KR')}개 <span>(과거 유사 날씨 ${signal.evidenceDays}일 비교)</span></li>`).join('')
    : '<li>향후 7일에는 고온(28℃ 이상) 또는 강한 비(15mm 이상) 기준의 추가 수요 신호가 없습니다.</li>';

  return `<section class="weather-outlook" aria-labelledby="weatherOutlookTitle"><div class="weather-outlook-heading"><div><p class="eyebrow">SEOUL WEATHER & DEMAND</p><h3 id="weatherOutlookTitle">향후 7일 날씨와 수요 참고</h3><p>서울 기준 예보입니다. 발주와 재고 확인에 참고하세요.</p></div><span>예보: Open-Meteo</span></div><div class="weather-days">${forecastCards}</div><div class="weather-estimate"><strong>날씨 기반 추정</strong><ul>${estimateText}</ul><p>참고용 규칙 기반 추정이며, 발주·재고 결정은 실제 판매 및 재고와 함께 확인하세요.</p></div></section>`;
}

// 판매량이 너무 적은 상품은 %가 크게 부풀려지므로, 이 기준 미만이면 증감률을 계산하지 않음
const MIN_BASELINE_WEEKLY_UNITS = 3; // 평소(직전 4주) 주간 판매량 최소 기준
const MIN_SEASON_WEEK_UNITS = 5;     // 성수기 1주 판매량 최소 기준
const MIN_COMPARE_UNITS = 3;
const MIN_COMPARE_AMOUNT = 100000;  // 분류별 전년 비교 시 전년 매출액(원) 최소 기준         // 전년 동일 주 비교 시 전년 판매량 최소 기준

function buildSeasonalAlerts(sales, saleItems, weather) {
  const settings = getSeasonalitySettings();
  const completedSales = sales.filter((sale) => sale.status === 'completed');
  const latestDate = completedSales.map((sale) => sale.sold_at.slice(0, 10)).sort().at(-1);
  if (!latestDate) return { alerts: [], watchlist: [], latestDate: '', settings, hasComparison: false };

  const salesById = new Map(completedSales.map((sale) => [sale.id, sale.sold_at.slice(0, 10)]));
  const productById = new Map(products.map((product) => [product.id, product]));
  const productName = (id) => productById.get(id)?.name || (String(id).startsWith('legacy-name:') ? String(id).slice('legacy-name:'.length) : '알 수 없는 상품');
  const rows = saleItems.map((item) => ({
    date: salesById.get(item.sale_id),
    quantity: Number(item.quantity),
    productId: item.product_id
  })).filter((item) => item.date);
  const productIds = [...new Set(rows.map((item) => item.productId))];
  const priorAnchor = sameDayPreviousYear(latestDate);
  const weatherByDate = new Map(weather.map((item) => [item.date, item]));
  const currentWeather = weatherByDate.get(latestDate);
  const alerts = [];

  function productUnits(productId, start, end) {
    return rows.reduce((sum, item) => sum + (item.productId === productId && item.date >= start && item.date <= end ? item.quantity : 0), 0);
  }

  productIds.forEach((productId) => {
    const candidateWeeks = Array.from({ length: 8 }, (_, index) => {
      const start = addDays(priorAnchor, settings.leadDays + index);
      const units = productUnits(productId, start, addDays(start, 6));
      const baseline = productUnits(productId, addDays(start, -28), addDays(start, -1)) / 4;
      return { start, units, baseline, increaseRate: baseline ? ((units - baseline) / baseline) * 100 : null };
    }).filter((candidate) => candidate.baseline >= MIN_BASELINE_WEEKLY_UNITS && candidate.units >= MIN_SEASON_WEEK_UNITS && candidate.increaseRate >= settings.threshold)
      .sort((a, b) => b.increaseRate - a.increaseRate);
    const bestCandidate = candidateWeeks[0];
    if (!bestCandidate) return;
    const lastYearStart = bestCandidate.start;
    const seasonUnits = bestCandidate.units;
    const baselineUnits = bestCandidate.baseline;

    const currentRecent = productUnits(productId, addDays(latestDate, -13), latestDate);
    const currentPrevious = productUnits(productId, addDays(latestDate, -27), addDays(latestDate, -14));
    const currentFourWeek = productUnits(productId, addDays(latestDate, -27), latestDate);
    const currentChange = currentPrevious ? ((currentRecent - currentPrevious) / currentPrevious) * 100 : null;
    const currentDailyAverage = currentRecent / 14;
    const stock = productById.get(productId)?.track_stock ? Number(productById.get(productId).product_stock?.[0]?.quantity || 0) : 0;
    const stockDays = currentDailyAverage > 0 ? Math.floor(stock / currentDailyAverage) : null;
    const lastYearWeather = weatherByDate.get(lastYearStart);
    const temperatureDifference = currentWeather && lastYearWeather ? Math.abs(Number(currentWeather.temp_mean) - Number(lastYearWeather.temp_mean)) : null;
    const similarWeather = temperatureDifference !== null && temperatureDifference <= 5;
    const risingNow = currentChange === null ? currentRecent > 0 : currentChange > 0;

    const increaseRate = ((seasonUnits - baselineUnits) / baselineUnits) * 100;
    alerts.push({
      productName: productName(productId), lastYearStart, seasonUnits, baselineUnits, increaseRate, currentChange, currentFourWeek, stock, stockDays,
      weatherText: lastYearWeather && currentWeather
        ? `작년 ${Number(lastYearWeather.temp_mean).toFixed(1)}°C/${Number(lastYearWeather.precipitation_mm || 0).toFixed(1)}mm · 최근 ${Number(currentWeather.temp_mean).toFixed(1)}°C/${Number(currentWeather.precipitation_mm || 0).toFixed(1)}mm`
        : '비교 가능한 날씨 기록이 부족합니다.',
      similarWeather, risingNow,
      priority: stockDays !== null && stockDays < 21 ? 3 : (risingNow || similarWeather ? 2 : 1)
    });
  });

  const watchlist = productIds.map((productId) => {
    const currentWeek = productUnits(productId, addDays(latestDate, -6), latestDate);
    const previousYearWeek = productUnits(productId, addDays(priorAnchor, -6), priorAnchor);
    const changeRate = previousYearWeek >= MIN_COMPARE_UNITS ? ((currentWeek - previousYearWeek) / previousYearWeek) * 100 : null;
    const stock = productById.get(productId)?.track_stock ? Number(productById.get(productId).product_stock?.[0]?.quantity || 0) : 0;
    return { productName: productName(productId), currentWeek, previousYearWeek, changeRate, stock };
  }).filter((item) => item.currentWeek || item.previousYearWeek)
    .sort((a, b) => Math.abs(b.changeRate || 0) - Math.abs(a.changeRate || 0) || b.currentWeek - a.currentWeek)
    .slice(0, 4);

  return { alerts: alerts.sort((a, b) => b.priority - a.priority || b.increaseRate - a.increaseRate).slice(0, 6), watchlist, latestDate, settings, hasComparison: true };
}

// ---------- 분석 화면: 이익·마진율 중심 수익성 분석 ----------
const MIN_PRODUCT_REVENUE = 200000; // 상품 순위에 넣을 최소 매출(원). 판매가 너무 적은 상품은 마진율이 왜곡됨

const ANALYTICS_PERIOD_TYPES = { month: '월별', quarter: '분기별', half: '반기별', year: '연도별' };

function analyticsPeriodOptions(type, maxMonth) {
  if (type === 'month') return Array.from({ length: maxMonth }, (_, i) => [i + 1, `${i + 1}월`]);
  if (type === 'quarter') return Array.from({ length: Math.ceil(maxMonth / 3) }, (_, i) => [i + 1, `${i + 1}분기`]);
  if (type === 'half') return Array.from({ length: Math.ceil(maxMonth / 6) }, (_, i) => [i + 1, `${i + 1}반기`]);
  return [[1, '연간']];
}

function analyticsPeriodControls(maxMonth = 12) {
  const options = analyticsPeriodOptions(selectedAnalyticsPeriodType, maxMonth);
  if (!options.some(([value]) => value === selectedAnalyticsPeriodIndex)) selectedAnalyticsPeriodIndex = options.at(-1)[0];
  return `<label for="analyticsPeriodType">집계 단위<select id="analyticsPeriodType">${Object.entries(ANALYTICS_PERIOD_TYPES).map(([value, label]) => `<option value="${value}" ${selectedAnalyticsPeriodType === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label><label for="analyticsPeriodIndex">조회 기간<select id="analyticsPeriodIndex">${options.map(([value, label]) => `<option value="${value}" ${selectedAnalyticsPeriodIndex === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label>`;
}

function analyticsSourceControls(maxMonth = 12) {
  return `<div class="analytics-source-controls">${analyticsPeriodControls(maxMonth)}<p class="analytics-scope-note">등록된 모든 판매 기록을 합쳐 표시합니다.</p></div><p class="analytics-refresh-message" id="analyticsRefreshMessage" role="status">${escapeText(analyticsRefreshError)}</p>`;
}

function bindAnalyticsSource() {
  document.querySelector('#analyticsPeriodType')?.addEventListener('change', event => {
    selectedAnalyticsPeriodType = event.target.value;
    selectedAnalyticsPeriodIndex = null;
    renderAnalytics(analyticsSales, analyticsSaleItems);
  });
  document.querySelector('#analyticsPeriodIndex')?.addEventListener('change', event => {
    selectedAnalyticsPeriodIndex = Number(event.target.value);
    renderAnalytics(analyticsSales, analyticsSaleItems);
  });
}

function applyAnalyticsSource() {
  // 과거 입력 자료와 현재 등록 자료를 모두 같은 판매 기록으로 보여준다.
  analyticsSource = 'all';
  const registeredSales = analyticsRaw.sales.map(row => ({ ...row, id: `sale:${row.id}`, source: 'registered' }));
  const registeredIds = new Set(analyticsRaw.sales.map(row => row.id));
  const registeredItems = analyticsRaw.items.filter(row => registeredIds.has(row.sale_id)).map(row => ({ ...row, sale_id: `sale:${row.sale_id}` }));
  const oldRows = analyticsRaw.legacy;
  const productId = row => row.product_id == null ? `legacy-name:${row.product_name_raw}` : row.product_id;
  analyticsSales = [...registeredSales, ...oldRows.map(row => ({ id: `legacy:${row.id}`, sold_at: row.sold_on, total_amount: Number(row.amount || 0), status: 'completed', source: 'legacy' }))];
  analyticsSaleItems = [...registeredItems, ...oldRows.map(row => ({ sale_id: `legacy:${row.id}`, product_id: productId(row), quantity: Number(row.quantity || 0), amount: Number(row.amount || 0) }))];
  analyticsProfit = [
    ...analyticsRaw.profit,
    ...oldRows.map(row => {
      const profit = legacySaleProfit(row);
      return { sold_at: row.sold_on, product_id: productId(row), product_name_raw: row.product_name_raw, quantity: Number(row.quantity || 0), amount: Number(row.amount || 0), cost_amount: profit == null || row.amount == null ? null : Number(row.amount) - profit, source: 'legacy' };
    }),
  ];
  renderAnalytics(analyticsSales, analyticsSaleItems);
}

async function refreshAnalyticsData() {
  if (currentProfile?.role !== 'admin') return;
  const version = ++analyticsRequestVersion;
  try {
    const [sales, items, profit, legacy] = await Promise.all([
      apiAll('sales?select=id,sold_at,total_amount,status&status=eq.completed&order=id.asc'),
      apiAll('sale_items?select=sale_id,product_id,quantity,amount&order=id.asc'),
      apiAll('v_sale_items_profit?select=sold_at,product_id,quantity,amount,cost_amount&status=eq.completed&order=sale_item_id.asc'),
      apiAll('sales_legacy?select=id,product_id,product_name_raw,sold_on,quantity,amount,unit_cost,profit&order=id.asc'),
    ]);
    if (version !== analyticsRequestVersion) return;
    analyticsRaw = { sales, items, profit, legacy };
    analyticsRefreshError = '';
    applyAnalyticsSource();
  } catch {
    if (version !== analyticsRequestVersion) return;
    analyticsRefreshError = '분석의 최신 자료를 불러오지 못했습니다. 저장 결과와는 별개이며, 현재 표시값은 이전 조회 기준일 수 있습니다. 새로고침해 확인해 주세요.';
    const message = document.querySelector('#analyticsRefreshMessage');
    if (message) message.textContent = analyticsRefreshError;
    else { document.querySelector('#analytics .panel').innerHTML = analyticsSourceControls(); bindAnalyticsSource(); }
    const dashboardMessage = document.querySelector('#dashboardAnalyticsRefreshMessage');
    if (dashboardMessage) dashboardMessage.textContent = analyticsRefreshError;
  }
}

function buildProfitAnalysis(sales, year, latestSaleDate, maxMonth) {
  if (!analyticsProfit.length) return '<p class="seasonal-empty">이익 데이터를 불러오지 못했습니다. 원가 데이터를 확인해 주세요.</p>';
  const categoryOf = new Map(products.map((product) => [product.id, product.product_categories?.name || '기타']));
  const nameOf = new Map([...products.map((product) => [product.id, product.name]), ...analyticsProfit.filter(row => row.product_name_raw).map(row => [row.product_id, row.product_name_raw])]);
  const allRows = analyticsProfit.map((row) => ({
    date: row.sold_at.slice(0, 10), month: row.sold_at.slice(0, 7),
    amount: Number(row.amount), cost: row.cost_amount == null ? null : Number(row.cost_amount), productId: row.product_id
  }));
  const rows = allRows.filter(row => row.cost != null && Number.isFinite(row.cost));
  if (!rows.length) return '<p class="notice" id="analyticsUnknownCost">원가·수익을 확인할 수 있는 기록이 없어 이익을 계산하지 않았습니다. 매입·원가 자료를 확인해 주세요.</p>';
  const previousYear = String(Number(year) - 1);
  const periodOptions = analyticsPeriodOptions(selectedAnalyticsPeriodType, maxMonth);
  if (!periodOptions.some(([value]) => value === selectedAnalyticsPeriodIndex)) selectedAnalyticsPeriodIndex = periodOptions.at(-1)[0];
  const periodIndex = selectedAnalyticsPeriodIndex;
  const startMonth = selectedAnalyticsPeriodType === 'month' ? periodIndex : selectedAnalyticsPeriodType === 'quarter' ? (periodIndex - 1) * 3 + 1 : selectedAnalyticsPeriodType === 'half' ? (periodIndex - 1) * 6 + 1 : 1;
  const endMonth = selectedAnalyticsPeriodType === 'month' ? periodIndex : selectedAnalyticsPeriodType === 'quarter' ? periodIndex * 3 : selectedAnalyticsPeriodType === 'half' ? periodIndex * 6 : maxMonth;
  const latestCutoff = latestSaleDate.slice(5, 10);
  const usesPartialLastMonth = Number(latestCutoff.slice(0, 2)) === endMonth && endMonth === maxMonth;
  const inPeriod = (row, target) => {
    if (!row.date.startsWith(target)) return false;
    const month = Number(row.date.slice(5, 7));
    if (month < startMonth || month > endMonth) return false;
    return !usesPartialLastMonth || month !== endMonth || row.date.slice(5, 10) <= latestCutoff;
  };
  const periodLabel = selectedAnalyticsPeriodType === 'year' ? `${year}년 ${maxMonth === 12 ? '연간' : `1월 ~ ${maxMonth}월`}` : `${year}년 ${periodOptions.find(([value]) => value === periodIndex)[1]}`;
  const totalOf = (list) => {
    const amount = list.reduce((sum, row) => sum + row.amount, 0);
    const cost = list.reduce((sum, row) => sum + row.cost, 0);
    return { amount, cost, profit: amount - cost, margin: amount > 0 ? ((amount - cost) / amount) * 100 : null };
  };
  const percentChange = (now, before) => (before > 0 ? ((now - before) / before) * 100 : null);
  const money = (value) => `${Math.round(value).toLocaleString('ko-KR')}원`;
  const nowRows = rows.filter((row) => inPeriod(row, year));
  const beforeRows = rows.filter((row) => inPeriod(row, previousYear));
  const now = totalOf(nowRows);
  const before = totalOf(beforeRows);
  const ordersNow = nowRows.length;
  const ordersBefore = beforeRows.length;

  // 상단 지표 카드: good은 증가가 좋은 지표(true)인지, 나쁜 지표(false: 원가)인지
  const card = (title, valueText, deltaText, change, good = true, icon = '📈', color = 'blue') => {
    const direction = change === null ? 'none' : (change >= 0) === good ? 'up' : 'down';
    return `<article><i class="summary-icon c-${color}" aria-hidden="true">${icon}</i><div class="summary-body"><p>${title}</p><strong>${valueText}</strong><span>전년 동기 대비 <em class="kpi-delta ${direction}">${deltaText}</em></span></div></article>`;
  };
  const percentText = (change) => (change === null ? '비교 기록 없음' : `${change >= 0 ? '▲ +' : '▼ '}${change.toFixed(1)}%`);
  const marginDiff = now.margin !== null && before.margin !== null ? now.margin - before.margin : null;
  const profitPerOrderNow = ordersNow ? now.profit / ordersNow : 0;
  const profitPerOrderBefore = ordersBefore ? before.profit / ordersBefore : 0;
  const cards = [
    card('매출총이익', nowRows.length ? money(now.profit) : '—', percentText(percentChange(now.profit, before.profit)), percentChange(now.profit, before.profit), true, '💰', 'blue'),
    card('마진율', now.margin === null ? '—' : `${now.margin.toFixed(1)}%`, marginDiff === null ? '비교 기록 없음' : `${marginDiff >= 0 ? '▲ +' : '▼ '}${marginDiff.toFixed(1)}%p`, marginDiff, true, '📈', 'green'),
    card('원가 합계', nowRows.length ? money(now.cost) : '—', percentText(percentChange(now.cost, before.cost)), percentChange(now.cost, before.cost), false, '📦', 'amber'),
    card('기록 1건당 이익', ordersNow ? money(profitPerOrderNow) : '—', percentText(percentChange(profitPerOrderNow, profitPerOrderBefore)), percentChange(profitPerOrderNow, profitPerOrderBefore), true, '🧾', 'purple')
  ].join('');

  // 분류별 수익성
  const byCategory = new Map();
  const addTo = (map, key, row) => {
    const entry = map.get(key) || { amount: 0, cost: 0 };
    entry.amount += row.amount; entry.cost += row.cost;
    map.set(key, entry);
  };
  nowRows.forEach((row) => addTo(byCategory, categoryOf.get(row.productId) || '기타', row));
  const beforeByCategory = new Map();
  beforeRows.forEach((row) => addTo(beforeByCategory, categoryOf.get(row.productId) || '기타', row));
  const categoryList = [...byCategory.entries()].map(([name, value]) => {
    const profit = value.amount - value.cost;
    const margin = value.amount > 0 ? (profit / value.amount) * 100 : 0;
    const previous = beforeByCategory.get(name);
    const previousMargin = previous && previous.amount >= MIN_COMPARE_AMOUNT ? ((previous.amount - previous.cost) / previous.amount) * 100 : null;
    return { name, amount: value.amount, profit, margin, revenueShare: now.amount ? (value.amount / now.amount) * 100 : 0, profitShare: now.profit ? (profit / now.profit) * 100 : 0, marginDiff: previousMargin === null ? null : margin - previousMargin };
  }).sort((a, b) => b.profit - a.profit);
  const averageMargin = now.margin ?? 0;
  categoryList.forEach((item) => {
    item.tags = [];
    if (item.revenueShare >= 10 && item.margin < averageMargin - 3) item.tags.push(['warn', '매출 큰데 마진 낮음']);
    if (item.profitShare >= 10 && item.margin >= averageMargin + 3) item.tags.push(['good', '수익 핵심']);
    if (item.marginDiff !== null && item.marginDiff <= -2) item.tags.push(['warn', '마진 하락']);
  });
  const marginMax = Math.max(...categoryList.map((item) => item.margin), 1);
  const categoryRows = categoryList.slice(0, 8).map((item) => `<tr>
      <td>${escapeText(item.name)}${item.tags.map(([kind, text]) => `<span class="profit-tag ${kind}">${text}</span>`).join('')}</td>
      <td>${money(item.amount)}</td><td>${money(item.profit)}</td>
      <td><div class="margin-cell"><b><i style="width:${Math.max(0, Math.round((item.margin / marginMax) * 100))}%"></i></b><span>${item.margin.toFixed(1)}%</span></div></td>
      <td>${item.profitShare.toFixed(1)}%</td>
      <td class="${item.marginDiff === null ? '' : item.marginDiff >= 0 ? 'up' : 'down'}">${item.marginDiff === null ? '—' : `${item.marginDiff >= 0 ? '▲ +' : '▼ '}${item.marginDiff.toFixed(1)}%p`}</td></tr>`).join('');

  // 상품별 수익성: 이익이 큰 상품 / 마진율이 낮은 상품
  const byProduct = new Map();
  nowRows.forEach((row) => addTo(byProduct, row.productId, row));
  const productList = [...byProduct.entries()].map(([id, value]) => ({
    name: nameOf.get(id) || '알 수 없는 상품', amount: value.amount, profit: value.amount - value.cost,
    margin: value.amount > 0 ? ((value.amount - value.cost) / value.amount) * 100 : 0
  })).filter((item) => item.amount >= MIN_PRODUCT_REVENUE);
  const topProfit = [...productList].sort((a, b) => b.profit - a.profit).slice(0, 5);
  const lowMargin = [...productList].sort((a, b) => a.margin - b.margin).slice(0, 5);
  const productTable = (list, mode) => `<table class="profit-table small"><thead><tr><th>상품</th><th>매출</th><th>${mode === 'profit' ? '이익' : '마진율'}</th></tr></thead><tbody>${list.map((item) => `<tr><td>${escapeText(item.name)}</td><td>${money(item.amount)}</td><td>${mode === 'profit' ? `${money(item.profit)} <small>(${item.margin.toFixed(1)}%)</small>` : `${item.margin.toFixed(1)}%`}</td></tr>`).join('') || '<tr><td colspan="3">기준을 넘는 상품이 없습니다.</td></tr>'}</tbody></table>`;

  // 월별 이익과 마진율 추이 (전체 기간)
  const monthMap = new Map();
  rows.forEach((row) => addTo(monthMap, row.month, row));
  const months = [...monthMap.keys()].sort();
  const monthData = months.map((month) => {
    const value = monthMap.get(month);
    const profit = value.amount - value.cost;
    return { month, profit, margin: value.amount > 0 ? (profit / value.amount) * 100 : 0 };
  });
  const profitMax = Math.max(...monthData.map((item) => Math.abs(item.profit)), 1);
  const hasLoss = monthData.some((item) => item.profit < 0);
  const profitBaseline = hasLoss ? 110 : 190;
  const lowMarginValue = Math.min(...monthData.map((item) => item.margin)) - 2;
  const highMarginValue = Math.max(...monthData.map((item) => item.margin)) + 2;
  const slot = 600 / monthData.length;
  const bars = monthData.map((item, index) => {
    const height = (Math.abs(item.profit) / profitMax) * (hasLoss ? 75 : 150);
    return `<rect class="pbar ${item.month.startsWith(year) ? 'selected' : ''}" x="${(index * slot + slot * 0.2).toFixed(1)}" y="${(item.profit < 0 ? profitBaseline : profitBaseline - height).toFixed(1)}" width="${(slot * 0.6).toFixed(1)}" height="${height.toFixed(1)}"><title>${item.month} · 이익 ${money(item.profit)} · 마진율 ${item.margin.toFixed(1)}%</title></rect>`;
  }).join('');
  const linePath = monthData.map((item, index) => {
    const y = 30 + (1 - (item.margin - lowMarginValue) / (highMarginValue - lowMarginValue)) * 130;
    return `${index ? 'L' : 'M'}${(index * slot + slot / 2).toFixed(1)} ${y.toFixed(1)}`;
  }).join(' ');
  const monthLabels = monthData.map((item) => `<span>${Number(item.month.slice(5, 7)) === 1 || item === monthData[0] ? `<small>${item.month.slice(2, 4)}년</small>` : ''}${Number(item.month.slice(5, 7))}</span>`).join('');

  // 자동 해석: 숫자에서 바로 읽히는 사실만 문장으로 정리
  const insights = [];
  if (marginDiff !== null) insights.push(`${periodLabel} 마진율은 ${now.margin.toFixed(1)}%로, 전년 같은 기간보다 ${Math.abs(marginDiff).toFixed(1)}%p ${marginDiff >= 0 ? '높습니다' : '낮습니다'}.`);
  const revenueChange = percentChange(now.amount, before.amount);
  const costChange = percentChange(now.cost, before.cost);
  if (revenueChange !== null && costChange !== null) insights.push(`매출은 ${revenueChange >= 0 ? '+' : ''}${revenueChange.toFixed(1)}%, 원가는 ${costChange >= 0 ? '+' : ''}${costChange.toFixed(1)}% 변했습니다.${costChange > revenueChange + 2 ? ' 원가가 매출보다 빠르게 늘어 마진이 줄 수 있습니다.' : ''}`);
  if (categoryList[0]) insights.push(`이익 기여 1위는 ${categoryList[0].name}으로 전체 이익의 ${categoryList[0].profitShare.toFixed(1)}%입니다.`);
  const weakCategories = categoryList.filter((item) => item.tags.some(([, text]) => text === '매출 큰데 마진 낮음'));
  if (weakCategories.length) insights.push(`${weakCategories.map((item) => item.name).join(', ')}은(는) 매출 비중이 큰데 마진율이 평균보다 낮습니다. 판매가나 매입 단가를 점검해 볼 만합니다.`);

  return `
    <p class="kpi-period">기준 기간: ${periodLabel}${usesPartialLastMonth ? ` · ${endMonth}월은 ${Number(latestCutoff.slice(3, 5))}일까지` : ''} · ${previousYear}년 같은 기간과 비교 (이익 = 매출 − 매입 원가)</p>
    ${allRows.filter(row => inPeriod(row, year) && row.cost == null).length ? `<p class="notice" id="analyticsUnknownCost">원가·수익을 확인할 수 없는 ${allRows.filter(row => inPeriod(row, year) && row.cost == null).length.toLocaleString('ko-KR')}개 품목 기록은 아래 이익·원가·마진율 집계에서 제외했습니다. 매출 합계에는 포함됩니다.</p>` : ''}
    <div class="analysis-kpis">${cards}</div>
    ${insights.length ? `<section class="profit-insights"><h3>한눈에 보기</h3><ul>${insights.map((text) => `<li>${escapeText(text)}</li>`).join('')}</ul></section>` : ''}
    <section class="profit-card">
      <div class="chart-title"><div><p class="eyebrow">PROFIT TREND</p><h3>월별 이익과 마진율 추이</h3></div><strong>마진율 ${Math.min(...monthData.map((item) => item.margin)).toFixed(1)}% ~ ${Math.max(...monthData.map((item) => item.margin)).toFixed(1)}%</strong></div>
      <div class="year-legend"><span><i class="legend-bar"></i>월 매출총이익 (진한 막대: ${year}년)</span><span><i class="legend-line"></i>마진율</span></div>
      <div class="profit-trend-scroll" style="--profit-months:${monthData.length}"><svg class="profit-chart" viewBox="0 0 600 220" preserveAspectRatio="none" role="img" aria-label="월별 이익과 마진율 추이"><line x1="0" y1="${profitBaseline}" x2="600" y2="${profitBaseline}"/><line x1="0" y1="120" x2="600" y2="120" class="guide"/><line x1="0" y1="50" x2="600" y2="50" class="guide"/>${bars}<path d="${linePath}"/></svg>
      <div class="profit-labels" style="grid-template-columns:repeat(${monthData.length},1fr)">${monthLabels}</div></div>
      <p class="profit-note">막대 위에 마우스를 올리면 월별 수치가 나옵니다. 마지막 달은 진행 중이라 이익이 작게 보일 수 있습니다.</p>
    </section>
    <section class="profit-card">
      <div class="chart-title"><div><p class="eyebrow">CATEGORY PROFITABILITY</p><h3>분류별 수익성</h3></div><strong>전체 마진율 ${now.margin === null ? '—' : `${now.margin.toFixed(1)}%`}</strong></div>
      <div class="table-wrap"><table class="profit-table category-table"><thead><tr><th>분류</th><th>매출</th><th>이익</th><th>마진율</th><th>이익 비중</th><th>마진율 변화(전년 동기)</th></tr></thead><tbody>${categoryRows}</tbody></table></div>
      <p class="profit-note">이익 순서입니다. "매출 큰데 마진 낮음"은 매출 비중 10% 이상이면서 마진율이 전체 평균보다 3%p 넘게 낮은 분류입니다.</p>
    </section>
    <section class="profit-card">
      <div class="chart-title"><div><p class="eyebrow">PRODUCT PROFITABILITY</p><h3>상품별 수익성</h3></div><strong>매출 ${Math.round(MIN_PRODUCT_REVENUE / 10000)}만 원 이상 상품</strong></div>
      <div class="profit-split"><div><h4>이익이 큰 상품 TOP 5</h4>${productTable(topProfit, 'profit')}</div><div><h4>마진율이 낮은 상품 5</h4>${productTable(lowMargin, 'margin')}</div></div>
    </section>`;
}

function renderAnalytics(sales, saleItems) {
  const view = document.querySelector('#analytics .panel');
  const years = [...new Set(sales.map((sale) => sale.sold_at.slice(0, 4)))].sort().reverse();
  if (!years.length) {
    view.innerHTML = `${analyticsSourceControls()}<p class="empty-message">등록된 판매 기록이 없습니다.</p>`;
    document.querySelector('#dashboardCharts').replaceChildren();
    document.querySelector('#dashboardInsights').hidden = true;
    bindAnalyticsSource(); return;
  }
  if (!years.includes(selectedAnalyticsYear)) selectedAnalyticsYear = years[0];
  const selectedSales = sales.filter((sale) => sale.sold_at.startsWith(selectedAnalyticsYear));
  const selectedYearMaxMonth = Math.max(...selectedSales.map((sale) => Number(sale.sold_at.slice(5, 7))), 1);
  const selectedSaleIds = new Set(selectedSales.map((sale) => sale.id));
  const selectedItems = saleItems.filter((item) => selectedSaleIds.has(item.sale_id));
  const latestSaleDate = sales.map((sale) => sale.sold_at.slice(0, 10)).sort().at(-1);
  const monthlySales = sales.reduce((result, sale) => {
    const key = sale.sold_at.slice(0, 7);
    result[key] = (result[key] || 0) + Number(sale.total_amount);
    return result;
  }, {});
  const yearSeries = years.map((year) => {
    const monthsWithSales = sales
      .filter((sale) => sale.sold_at.startsWith(year))
      .map((sale) => Number(sale.sold_at.slice(5, 7)));
    const lastRecordedMonth = Math.max(...monthsWithSales, 0);
    return {
      year,
      points: Array.from({ length: 12 }, (_, index) => index + 1 <= lastRecordedMonth
        ? monthlySales[`${year}-${String(index + 1).padStart(2, '0')}`] || 0
        : null)
    };
  });
  // 처음에는 선택한 연도의 마지막 판매월을 기본으로 누른 상태로 둠
  const activeMonth = selectedAnalyticsMonth === null
    ? yearSeries.find((series) => series.year === selectedAnalyticsYear).points.reduce((last, amount, index) => amount === null ? last : index + 1, 0)
    : selectedAnalyticsMonth;
  const revenue = selectedSales.reduce((sum, sale) => sum + Number(sale.total_amount), 0);
  const units = selectedItems.reduce((sum, item) => sum + Number(item.quantity), 0);
  const max = Math.max(...yearSeries.flatMap((series) => series.points.filter((amount) => amount !== null)), 1);
  const lineColors = ['#2f8a68', '#5b7cfa', '#e79a3b', '#ba5dd0', '#d65b6c'];
  const graphLines = yearSeries.map((series, seriesIndex) => {
    let drawing = false;
    const path = series.points.map((amount, index) => {
      if (amount === null) { drawing = false; return ''; }
      const x = 25 + index * 50;
      const y = 170 - (amount / max) * 125;
      const command = drawing ? 'L' : 'M';
      drawing = true;
      return `${command}${x} ${y}`;
    }).join(' ');
    return path ? `<path d="${path}" style="stroke:${lineColors[seriesIndex % lineColors.length]}"/>` : '';
  }).join('');
  const labels = Array.from({ length: 12 }, (_, index) => `<button type="button" class="month-pick ${activeMonth === index + 1 ? 'active' : ''}" data-month="${index + 1}" aria-pressed="${activeMonth === index + 1}">${index + 1}월</button>`).join('');
  const focusX = 25 + (activeMonth - 1) * 50;
  const monthFocus = activeMonth ? `<line class="month-focus" x1="${focusX}" y1="20" x2="${focusX}" y2="170"/>` : '';
  const calendarEvents = [
    { start: '2025-10-03', end: '2025-10-09', label: '추석·개천절·한글날 연휴', note: '장기 연휴 기간' },
    { start: '2026-09-24', end: '2026-09-26', label: '추석 연휴', note: '명절 운영 일정 확인' },
    { start: '2026-10-05', end: '2026-10-05', label: '개천절 대체공휴일', note: '거래처 운영일 확인' },
    { start: '2026-10-09', end: '2026-10-09', label: '한글날', note: '거래처 운영일 확인' }
  ].filter((event) => years.includes(event.start.slice(0, 4)) && event.start <= latestSaleDate);
  // 같은 기간(선택한 월, 없으면 연초~기준일)의 분류별 매출을 올해와 전년으로 나눠 계산
  const previousYear = String(Number(selectedAnalyticsYear) - 1);
  const cutoffDay = selectedAnalyticsYear === years[0] ? latestSaleDate.slice(5, 10) : '12-31';
  const lastSaleMonth = Number(latestSaleDate.slice(5, 7));
  // 올해 진행 중인 달은 전년도도 같은 날짜까지만 비교
  const partialMonth = selectedAnalyticsYear === years[0] && activeMonth === lastSaleMonth;
  const periodLabel = activeMonth
    ? `${activeMonth}월${partialMonth ? ` 1일 ~ ${Number(cutoffDay.slice(3, 5))}일` : ''}`
    : `1월 1일 ~ ${Number(cutoffDay.slice(0, 2))}월 ${Number(cutoffDay.slice(3, 5))}일`;
  const inPeriod = (soldAt) => activeMonth
    ? Number(soldAt.slice(5, 7)) === activeMonth && (!partialMonth || soldAt.slice(5, 10) <= cutoffDay)
    : soldAt.slice(5, 10) <= cutoffDay;
  const categoryTotalsOf = (year) => {
    const saleIds = new Set(sales.filter((sale) => sale.sold_at.startsWith(year) && inPeriod(sale.sold_at)).map((sale) => sale.id));
    return saleItems.reduce((result, item) => {
      if (!saleIds.has(item.sale_id)) return result;
      const product = products.find((entry) => entry.id === item.product_id);
      const category = product?.product_categories?.name || '기타';
      result[category] = (result[category] || 0) + Number(item.amount);
      return result;
    }, {});
  };
  const thisTotals = categoryTotalsOf(selectedAnalyticsYear);
  const lastTotals = categoryTotalsOf(previousYear);
  const rankOf = (totals) => Object.entries(totals).sort((a, b) => b[1] - a[1]).map(([name]) => name);
  const thisRank = rankOf(thisTotals);
  const lastRank = rankOf(lastTotals);
  const categories = thisRank.slice(0, 6).map((name, index) => {
    const now = thisTotals[name];
    const before = lastTotals[name] || 0;
    const lastPosition = lastRank.indexOf(name);
    return {
      name, now, before, rank: index + 1,
      rankMove: lastPosition === -1 ? null : lastPosition - index, // 양수면 순위 상승
      change: before >= MIN_COMPARE_AMOUNT ? ((now - before) / before) * 100 : null
    };
  });
  const changeMax = Math.max(...categories.map((item) => Math.abs(item.change || 0)), 10);
  const categoryRows = categories.map((item) => {
    const width = item.change === null ? 0 : Math.round((Math.abs(item.change) / changeMax) * 100);
    const direction = item.change === null ? 'none' : item.change >= 0 ? 'up' : 'down';
    const rankText = item.rankMove === null ? '신규' : item.rankMove > 0 ? `▲${item.rankMove}` : item.rankMove < 0 ? `▼${-item.rankMove}` : '－';
    const changeText = item.change === null ? (item.before > 0 ? '기준 적음' : '전년 없음') : `${item.change >= 0 ? '+' : ''}${Math.round(item.change)}%`;
    return `<div class="category-row"><em>${item.rank}</em><span>${item.name}<small>${Math.round(item.now / 10000).toLocaleString('ko-KR')}만 · 전년 ${Math.round(item.before / 10000).toLocaleString('ko-KR')}만</small></span><b class="${direction}"><i style="width:${width}%"></i></b><strong class="${direction}">${changeText}</strong><u>${rankText}</u></div>`;
  }).join('');
  const categoryBody = categories.length
    ? `<div class="category-rows">${categoryRows}</div>`
    : '<p class="seasonal-empty">선택한 기간의 판매 기록이 없습니다.</p>';
  const seasonal = buildSeasonalAlerts(sales, saleItems, analyticsWeather);
  const weatherOutlook = buildWeatherOutlook(sales, saleItems, analyticsWeather, analyticsForecast, analyticsForecastError);
  view.innerHTML = `
    <div class="analysis-heading"><div><p class="eyebrow">PROFIT ANALYSIS</p><h2>수익 분석</h2><p>현재 판매·원가·재고를 바탕으로 수익을 점검하고, 발주가 필요한 상품을 찾는 화면입니다.</p></div><label class="analysis-year-label" for="analyticsYear">조회 연도<select id="analyticsYear">${years.map((year) => `<option value="${year}" ${year === selectedAnalyticsYear ? 'selected' : ''}>${year}년</option>`).join('')}</select></label></div>
    ${analyticsSourceControls(selectedYearMaxMonth)}
    <p class="analytics-scope-note" id="analyticsRevenueSummary">${selectedAnalyticsYear}년 전체 매출 합계 ${won(revenue)} · 판매 기록 ${selectedSales.length.toLocaleString('ko-KR')}건 · 판매 수량 ${countText(units)}개</p>
    ${analyticsRaw.legacy.some(row => row.sold_on.startsWith(selectedAnalyticsYear) && row.amount == null) ? '<p class="notice">매출액이 없는 기록은 매출·이익 합계에서 제외했습니다.</p>' : ''}
    ${buildProfitAnalysis(sales, selectedAnalyticsYear, latestSaleDate, selectedYearMaxMonth)}
    <div class="analysis-grid">
      <section class="trend-card"><div class="chart-title"><div><p class="eyebrow">MONTH TREND</p><h3>연도별 월 매출 비교</h3></div><strong>전체 최고 ${Math.round(max).toLocaleString('ko-KR')}원</strong></div><div class="year-legend">${yearSeries.map((series, index) => `<span><i style="background:${lineColors[index % lineColors.length]}"></i>${series.year}년</span>`).join('')}</div><svg viewBox="0 0 600 200" preserveAspectRatio="none" role="img" aria-label="연도별 월 매출 비교"><line x1="0" y1="170" x2="600" y2="170"/><line x1="0" y1="105" x2="600" y2="105"/><line x1="0" y1="40" x2="600" y2="40"/>${monthFocus}${graphLines}</svg><div class="chart-labels">${labels}</div><div class="chart-events" aria-label="기간 중 주요 일정"><strong>기간 일정</strong>${calendarEvents.length ? calendarEvents.map((event) => `<span><b>${event.start}${event.end !== event.start ? ` ~ ${event.end}` : ''}</b>${event.label} · ${event.note}</span>`).join('') : '<span>표시할 명절·공휴일 일정이 없습니다.</span>'}</div></section>
      <section class="category-card"><p class="eyebrow">CATEGORY CHANGE</p><h3>분류별 전년 대비 증감</h3><p class="category-period">${selectedAnalyticsYear}년 vs ${previousYear}년 · ${periodLabel}${activeMonth ? ' <button type="button" class="month-reset" id="monthReset">연초부터 누계로 보기</button>' : ' · 아래 월 버튼을 누르면 그 달만 비교'}</p>${categoryBody}</section>
    </div>
    ${weatherOutlook}
    <section class="seasonal-panel"><div class="seasonal-heading"><div><p class="eyebrow">SEASONAL DEMAND INTELLIGENCE</p><h3>상품별 계절 수요 알림</h3><p>${seasonal.latestDate ? `${seasonal.latestDate} 판매 기록 기준 · 상품별 전년도 동일 시점의 다음 ${seasonal.settings.leadDays}일을 비교합니다.` : '판매 기록을 불러오는 중입니다.'}</p></div><div class="seasonal-settings"><label>증가 기준<input id="seasonalityThreshold" type="number" min="1" max="200" value="${seasonal.settings.threshold}" />%</label><label>사전 알림<input id="seasonalityLeadDays" type="number" min="7" max="60" value="${seasonal.settings.leadDays}" />일 전</label></div></div>
      <p class="weather-note">날씨 비교: ${seasonal.latestDate || '기준일 없음'}의 기존 기록과 전년도 수요 증가 시점의 기록을 사용합니다. 향후 7일 예보는 현재 연결된 데이터에 없어 표시하지 않습니다.</p>
      <div class="seasonal-alert-list">${seasonal.alerts.length ? seasonal.alerts.map((alert) => `<article class="seasonal-alert ${alert.priority >= 2 ? 'high' : ''}"><div><p class="alert-category">${escapeText(alert.productName)}</p><h4>작년 ${formatDate(alert.lastYearStart)}부터 수요가 ${Math.round(alert.increaseRate)}% 증가했습니다.</h4><p>최근 추세 ${alert.currentChange === null ? '비교 데이터 부족' : `${alert.currentChange >= 0 ? '+' : ''}${Math.round(alert.currentChange)}%`} · ${alert.weatherText}</p></div><dl><div><dt>작년 성수기 1주</dt><dd>${Math.round(alert.seasonUnits).toLocaleString('ko-KR')}</dd></div><div><dt>올해 최근 4주</dt><dd>${Math.round(alert.currentFourWeek).toLocaleString('ko-KR')}</dd></div><div><dt>현재 재고</dt><dd>${Math.round(alert.stock).toLocaleString('ko-KR')}</dd></div><div><dt>예상 소진</dt><dd>${alert.stockDays === null ? '산정 불가' : `${alert.stockDays}일`}</dd></div></dl><p class="alert-action">${alert.priority >= 2 ? '권장: 발주 필요 여부를 지금 확인하세요.' : '권장: 성수기 전 재고와 발주 일정을 점검하세요.'}</p></article>`).join('') : `<p class="seasonal-empty">이번 주에는 사전 알림 조건을 만족한 상품이 없습니다. 아래 전년 동일 주 비교로 변화를 확인하세요.</p>`}</div>
      <section class="seasonal-watch"><h4>상품별 전년 동일 주 비교</h4><div>${seasonal.watchlist.map((item) => `<article><p>${escapeText(item.productName)}</p><strong>${item.changeRate === null ? '비교 불가' : `${item.changeRate >= 0 ? '+' : ''}${Math.round(item.changeRate)}%`}</strong><span>올해 ${Math.round(item.currentWeek)} · 전년 ${Math.round(item.previousYearWeek)} · 재고 ${Math.round(item.stock)}</span></article>`).join('') || '<p class="seasonal-empty">전년 동일 주 비교 데이터가 없습니다.</p>'}</div></section>
    </section>`;
  const dashboardCharts = document.querySelector('#dashboardCharts');
  const dashboardInsights = document.querySelector('#dashboardInsights');
  const analysisGrid = view.querySelector('.analysis-grid');
  if (dashboardCharts && dashboardInsights && analysisGrid) {
    const scope = document.createElement('p'); scope.className = 'analytics-scope-note'; scope.id = 'dashboardAnalyticsScope';
    scope.textContent = `분류 비교 연도: ${selectedAnalyticsYear}년 · 분석 기간은 수익 분석 화면에서 바꿀 수 있습니다.`;
    const refreshMessage = document.createElement('p'); refreshMessage.className = 'analytics-refresh-message'; refreshMessage.id = 'dashboardAnalyticsRefreshMessage'; refreshMessage.setAttribute('role', 'status'); refreshMessage.textContent = analyticsRefreshError;
    dashboardCharts.replaceChildren(scope, refreshMessage, analysisGrid);
    dashboardInsights.hidden = false;
  }
  bindAnalyticsSource();
  document.querySelectorAll('.month-pick').forEach((button) => button.addEventListener('click', () => {
    const month = Number(button.dataset.month);
    selectedAnalyticsMonth = activeMonth === month ? 0 : month;
    renderAnalytics(analyticsSales, analyticsSaleItems);
  }));
  document.querySelector('#monthReset')?.addEventListener('click', () => {
    selectedAnalyticsMonth = 0;
    renderAnalytics(analyticsSales, analyticsSaleItems);
  });
  document.querySelector('#analyticsYear').addEventListener('change', (event) => {
    selectedAnalyticsYear = event.target.value;
    selectedAnalyticsMonth = null;
    renderAnalytics(analyticsSales, analyticsSaleItems);
  });
  ['seasonalityThreshold', 'seasonalityLeadDays'].forEach((id) => {
    document.querySelector(`#${id}`).addEventListener('change', () => {
      localStorage.setItem('pharmacy-seasonality-settings', JSON.stringify({
        threshold: Number(document.querySelector('#seasonalityThreshold').value) || 30,
        leadDays: Number(document.querySelector('#seasonalityLeadDays').value) || 5
      }));
      renderAnalytics(analyticsSales, analyticsSaleItems);
    });
  });
}

// ---------- 판매 내역 (판매 관리 화면 하단) ----------
const salesHistoryMonth = document.querySelector('#salesHistoryMonth');
const salesHistorySummary = document.querySelector('#salesHistorySummary');
const salesHistoryMessage = document.querySelector('#salesHistoryMessage');
const salesHistoryBody = document.querySelector('#salesHistoryBody');

const won = (value) => `${Math.round(value).toLocaleString('ko-KR')}원`;
const countText = (value) => Number(value.toFixed(3)).toLocaleString('ko-KR');
const escapeText = (value) => String(value).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

// 신규 판매와 엑셀 과거 자료의 조회 가능한 월을 함께 표시합니다. 기존 읽기 권한을 따릅니다.
let salesHistoryRequestVersion = 0;
async function prepareSalesHistory(preferredMonth = '') {
  try {
    const [salesDates, importedDates] = await Promise.all([
      apiAll('sales?select=sold_at&status=eq.completed&order=sold_at.asc'),
      apiAll('sales_legacy?select=sold_on&order=sold_on.asc'),
    ]);
    const months = [...new Set([
      ...salesDates.map((row) => row.sold_at.slice(0, 7)),
      ...importedDates.map((row) => row.sold_on.slice(0, 7)),
    ])].sort().reverse();
    if (!months.length) {
      salesHistoryMonth.replaceChildren(); salesHistoryMonth.disabled = true;
      salesHistoryRows = []; salesHistoryBody.replaceChildren(); salesHistorySummary.hidden = true;
      salesHistoryMessage.textContent = '등록된 판매 내역이 없습니다.';
      return;
    }
    const previous = preferredMonth || salesHistoryMonth.value;
    const selected = months.includes(previous) ? previous : months[0];
    salesHistoryMonth.replaceChildren(...months.map((value) => new Option(`${value.slice(0, 4)}년 ${Number(value.slice(5, 7))}월`, value, false, value === selected)));
    salesHistoryMonth.disabled = false;
    await loadSalesHistory();
  } catch {
    salesHistoryMessage.textContent = '판매 내역을 불러오지 못했습니다. 연결 상태를 확인한 뒤 새로고침해 주세요.';
  }
}

async function loadSalesHistory() {
  const month = salesHistoryMonth.value;
  if (!month) return;
  const version = ++salesHistoryRequestVersion;
  const nextMonth = shiftMonth(month, 1);
  salesHistoryRows = []; salesHistoryBody.replaceChildren(); salesHistorySummary.hidden = true;
  salesHistoryMessage.textContent = '판매 내역을 불러오고 있습니다.';
  try {
    const [rows, imported] = await Promise.all([
      apiAll(`sale_items?select=product_id,quantity,amount,sales!inner(id,sold_at,status)&sales.status=eq.completed&sales.sold_at=gte.${month}-01&sales.sold_at=lt.${nextMonth}-01&order=id.asc`),
      apiAll(`sales_legacy?select=id,sold_on,product_id,product_name_raw,quantity,amount&sold_on=gte.${month}-01&sold_on=lt.${nextMonth}-01&order=id.asc`),
    ]);
    if (version !== salesHistoryRequestVersion) return;
    salesHistoryRows = [
      ...rows.map((row) => ({ saleId: `sale:${row.sales.id}`, date: row.sales.sold_at.slice(0, 10), productId: row.product_id, productName: '', quantity: Number(row.quantity), amount: Number(row.amount), imported: false })),
      ...imported.map((row) => ({ saleId: `legacy:${row.id}`, date: row.sold_on, productId: row.product_id, productName: row.product_name_raw, quantity: Number(row.quantity || 0), amount: Number(row.amount || 0), imported: true })),
    ];
    renderSalesHistory();
  } catch {
    if (version !== salesHistoryRequestVersion) return;
    salesHistoryRows = []; salesHistoryBody.replaceChildren(); salesHistorySummary.hidden = true;
    salesHistoryMessage.textContent = '판매 내역을 불러오지 못했습니다. 연결 상태를 확인한 뒤 다시 조회해 주세요.';
  }
}

function renderSalesHistory() {
  const rows = salesHistoryRows;
  if (!rows.length) {
    salesHistorySummary.hidden = true;
    salesHistoryBody.replaceChildren();
    salesHistoryMessage.textContent = '선택한 월의 판매 내역이 없습니다.';
    return;
  }
  const productById = new Map(products.map((product) => [product.id, product]));
  const totalAmount = rows.reduce((sum, row) => sum + row.amount, 0);
  const totalQuantity = rows.reduce((sum, row) => sum + row.quantity, 0);
  const saleCount = new Set(rows.map((row) => row.saleId)).size;
  const importedCount = rows.filter((row) => row.imported).length;
  const dayCount = new Set(rows.map((row) => row.date)).size;
  salesHistorySummary.textContent = `${salesHistoryMonth.value} · 기록 ${saleCount.toLocaleString('ko-KR')}건${importedCount ? ` (엑셀 ${importedCount.toLocaleString('ko-KR')}줄 포함)` : ''} · 수량 ${countText(totalQuantity)}개 · 매출액 ${won(totalAmount)} · 영업일 평균 ${won(totalAmount / dayCount)}`;
  salesHistorySummary.hidden = false;
  salesHistoryMessage.textContent = salesHistoryView === 'daily'
    ? '날짜를 누르면 그날 판매한 품목을 볼 수 있습니다.'
    : '매출액이 큰 품목 순서입니다. 비중은 이 달 전체 매출액 대비입니다.';
  if (importedCount) salesHistoryMessage.textContent += ' 엑셀 자료는 영수증 번호가 없어 품목 한 줄을 한 기록으로 표시합니다.';
  const productKey = (row) => row.productId != null ? `product:${row.productId}` : `name:${row.productName}`;

  if (salesHistoryView === 'daily') {
    const byDate = new Map();
    rows.forEach((row) => {
      const day = byDate.get(row.date) || { sales: new Set(), quantity: 0, amount: 0, items: new Map() };
      day.sales.add(row.saleId);
      day.quantity += row.quantity;
      day.amount += row.amount;
      const key = productKey(row);
      const item = day.items.get(key) || { productId: row.productId, productName: row.productName, quantity: 0, amount: 0 };
      item.quantity += row.quantity;
      item.amount += row.amount;
      day.items.set(key, item);
      byDate.set(row.date, day);
    });
    const dates = [...byDate.keys()].sort().reverse();
    salesHistoryBody.innerHTML = `<div class="table-wrap"><div class="history-head"><span>일자</span><span>기록 수</span><span>판매수량</span><span>매출액</span></div>
      ${dates.map((date, index) => {
        const day = byDate.get(date);
        const itemRows = [...day.items.values()].sort((a, b) => b.amount - a.amount).map((item) => {
          const product = productById.get(item.productId);
          return `<tr><td>${escapeText(product?.name || item.productName || '알 수 없는 상품')}</td><td></td><td>${countText(item.quantity)}</td><td>${won(item.amount)}</td></tr>`;
        }).join('');
        return `<details class="history-day" ${index === 0 ? 'open' : ''}><summary><span>${date}</span><span>${day.sales.size}건</span><span>${countText(day.quantity)}개</span><strong>${won(day.amount)}</strong></summary><table class="history-table history-items"><colgroup><col style="width:34.1%"><col style="width:14.6%"><col style="width:22%"><col style="width:29.3%"></colgroup><tbody>${itemRows}</tbody></table></details>`;
      }).join('')}
      <div class="history-total"><span>월 합계</span><span>${saleCount}건</span><span>${countText(totalQuantity)}개</span><strong>${won(totalAmount)}</strong></div></div>`;
  } else {
    const byProduct = new Map();
    rows.forEach((row) => {
      const key = productKey(row);
      const item = byProduct.get(key) || { productId: row.productId, productName: row.productName, quantity: 0, amount: 0 };
      item.quantity += row.quantity;
      item.amount += row.amount;
      byProduct.set(key, item);
    });
    const list = [...byProduct.entries()].sort((a, b) => b[1].amount - a[1].amount);
    salesHistoryBody.innerHTML = `<div class="table-wrap"><table class="history-table"><thead><tr><th>상품명</th><th>분류</th><th>판매수량</th><th>매출액</th><th>비중</th></tr></thead><tbody>
      ${list.map(([, item]) => {
        const product = productById.get(item.productId);
        return `<tr><td>${escapeText(product?.name || item.productName || '알 수 없는 상품')}</td><td>${escapeText(product?.product_categories?.name || '기타')}</td><td>${countText(item.quantity)}</td><td>${won(item.amount)}</td><td>${totalAmount ? (item.amount / totalAmount * 100).toFixed(1) + '%' : '—'}</td></tr>`;
      }).join('')}
      <tr class="history-sum"><td>월 합계</td><td></td><td>${countText(totalQuantity)}</td><td>${won(totalAmount)}</td><td>100%</td></tr></tbody></table></div>`;
  }
}

salesHistoryMonth.addEventListener('change', loadSalesHistory);
document.querySelectorAll('.history-tab').forEach((tab) => tab.addEventListener('click', () => {
  salesHistoryView = tab.dataset.historyView;
  document.querySelectorAll('.history-tab').forEach((other) => {
    other.classList.toggle('active', other === tab);
    other.setAttribute('aria-selected', String(other === tab));
  });
  renderSalesHistory();
}));

const TASK_STATUS_LABEL = { todo: '할 일', doing: '진행 중', done: '완료', hold: '보류' };

// 대시보드 맨 위 "이번 한 주 일정": 오늘부터 7일을 한 줄 달력으로 보여 준다.
// 칸마다 그날의 예약·공유 업무와(관리자에게만) "알림 보낼 때예요" 후보를 함께 보여 준다. 누르면 업무 화면 / 메시지 화면으로 간다.
const WEEK_DAY_COUNT = 7;

function renderTodaySchedule() {
  const strip = document.querySelector('#weekStrip');
  const empty = document.querySelector('#todayScheduleEmpty');
  if (!strip || !empty) return;
  const today = getLocalDate();
  const isAdmin = currentProfile?.role === 'admin';
  const candidatesByDay = MessagingCore.candidatesByDay(isAdmin ? reminderCandidates.filter((candidate) => candidate.ready) : [], today, WEEK_DAY_COUNT);
  let total = 0;
  const cells = [...candidatesByDay.keys()].map((date, index) => {
    const dayTasks = tasks.filter((task) => task.due_date === date).sort((a, b) => {
      if (a.scheduled_time && b.scheduled_time) return a.scheduled_time.localeCompare(b.scheduled_time);
      if (a.scheduled_time) return -1;
      if (b.scheduled_time) return 1;
      return 0;
    });
    const dayCandidates = candidatesByDay.get(date);
    total += dayTasks.length + dayCandidates.length;
    const cell = document.createElement('article');
    cell.className = `week-day${index === 0 ? ' is-today' : ''}`;
    cell.dataset.date = date;
    const head = document.createElement('header');
    head.className = 'week-day-head';
    const meta = dateMeta(date);
    head.textContent = `${index === 0 ? '오늘 · ' : index === 1 ? '내일 · ' : ''}${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}(${meta.weekday})`;
    cell.append(head);
    dayTasks.forEach((task) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = `week-item task status-${task.status}`;
      const time = document.createElement('span');
      time.className = 'week-item-time';
      time.textContent = task.scheduled_time ? task.scheduled_time.slice(0, 5) : '시간 미정';
      const title = document.createElement('span');
      title.className = 'week-item-title';
      title.textContent = task.title;
      item.append(time, title);
      item.addEventListener('click', () => {
        [...menuButtons].find((button) => button.dataset.view === 'tasks')?.click();
        showTask(task);
      });
      cell.append(item);
    });
    dayCandidates.forEach((candidate) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'week-item cand';
      item.title = '눌러서 알림 문자 만들기';
      const label = document.createElement('span');
      label.className = 'week-item-time';
      label.textContent = candidate.overdue ? '🔔 지났어요' : '🔔 알림 보낼 때예요';
      const title = document.createElement('span');
      title.className = 'week-item-title';
      title.textContent = `${candidate.petName} · ${candidate.productName}`;
      item.append(label, title);
      item.addEventListener('click', () => msgOpenCandidate(candidate));
      cell.append(item);
    });
    if (!dayTasks.length && !dayCandidates.length) {
      const none = document.createElement('p');
      none.className = 'week-day-none';
      none.textContent = '일정 없음';
      cell.append(none);
    }
    return cell;
  });
  strip.replaceChildren(...cells);
  empty.hidden = total > 0;
  empty.textContent = '이번 한 주에 등록된 예약·업무가 없습니다.';
}

// ---------- 알림 후보(알림 4단계, 관리자 전용): 저장된 다음 알림일에서 "알림 보낼 때예요" 목록을 만든다 ----------
let reminderCandidates = [];
let reminderCandidatesRequest = 0;

async function loadReminderCandidates() {
  const version = ++reminderCandidatesRequest;
  if (currentProfile?.role !== 'admin') { reminderCandidates = []; renderTodaySchedule(); msgRenderCandidates(); return; }
  try {
    // 서버는 한 번에 1000행까지만 주므로 apiAll로 나눠 받는다. 지난 지 오래된 알림일은 후보가 될 수 없어 읽지 않는다(접종 유예 7일 + 여유).
    const dueRows = await apiAll(`pet_next_due?select=pet_id,product_id,due_on,sold_on&due_on=gte.${MessagingCore.addDays(getLocalDate(), -14)}&order=due_on.asc,pet_id.asc,product_id.asc`);
    let candidates = [];
    if (dueRows.length) {
      const petIds = [...new Set(dueRows.map((row) => row.pet_id))].join(',');
      const productIds = [...new Set(dueRows.map((row) => row.product_id))].join(',');
      const [rules, pets, prefs, logs, saleRows] = await Promise.all([
        apiAll('reminder_rules?select=product_id,kind,lead_days&product_id=not.is.null&order=id.asc'),
        apiAll(`pets?select=id,name,owner_id&id=in.(${petIds})&order=id.asc`),
        apiAll('owner_reminder_pref?select=owner_id,status&order=owner_id.asc'),
        apiAll(`reminder_log?select=pet_id,kind,ref_key,due_on,status&pet_id=in.(${petIds})&status=in.(sent,skip)&order=id.asc`),
        apiAll(`sale_items?select=id,pet_id,product_id,sales(sold_at,status)&pet_id=in.(${petIds})&product_id=in.(${productIds})&order=id.asc`)
      ]);
      const validPurchases = new Set();
      saleRows.forEach((row) => {
        // sold_at는 서버가 UTC로 돌려주므로 한국 날짜로 바꿔 판매일(sold_on)과 맞춘다(한국 시각 새벽 판매가 전날로 잘리지 않게)
        if (row.sales && row.sales.status !== 'cancelled' && row.sales.sold_at) validPurchases.add(`${row.pet_id}:${row.product_id}:${MessagingCore.toKstDate(row.sales.sold_at)}`);
      });
      candidates = MessagingCore.buildCandidates({
        today: getLocalDate(), dueRows, rules, pets, prefs, logs, validPurchases,
        productNames: new Map(products.map((product) => [product.id, product.name]))
      });
    }
    if (version !== reminderCandidatesRequest) return; // 더 최근에 시작한 불러오기가 있으면 이 결과는 버린다
    reminderCandidates = candidates;
    msgCandidatesFailed = false;
  } catch {
    if (version !== reminderCandidatesRequest) return;
    msgCandidatesFailed = true; // 불러오지 못해도 이전 목록은 그대로 두고 안내만 한다
  }
  renderTodaySchedule();
  msgRenderCandidates();
}

// 후보를 눌러 메시지 화면으로 간다. 재구매는 (광고) 표시와 수신거부 안내가 든 문구, 접종은 접종 안내 문구가 채워진다.
async function msgOpenCandidate(candidate) {
  const isVaccine = candidate.kind === 'vaccine';
  await msgOpenWith({ petId: candidate.petId, type: isVaccine ? 'vaccine' : 'custom', dueDate: isVaccine ? candidate.dueOn : '' });
  if (msgPetId !== candidate.petId) return; // 반려동물을 못 찾았으면 이어 가지 않는다
  msgCandidate = { kind: candidate.kind, refKey: candidate.refKey, dueOn: candidate.dueOn };
  if (isVaccine) {
    msgVaccine = MSG_OTHER_VACCINE;
    msgVaccineOther.value = candidate.productName;
    msgVaccineOther.hidden = false;
    msgSetPressed(msgVaccineChoices, (button) => button.dataset.vaccine === MSG_OTHER_VACCINE);
    msgRefreshAll();
  } else {
    msgText.value = MessagingCore.rebuyText({ petName: msgPetName || candidate.petName, productName: candidate.productName, clinicName: msgClinicName.value.trim(), clinicPhone: msgClinicPhoneOn.checked ? msgClinicPhone.value.trim() : '' });
    msgTextEdited = true;
    msgRefreshAll();
  }
}

async function msgSkipCandidate(candidate, button) {
  if (button.disabled) return;
  button.disabled = true;
  let ok = false;
  try {
    const response = await api('rpc/rpc_log_reminder', {
      method: 'POST',
      body: JSON.stringify({ p_client_key: msgNewKey(), p_pet_id: candidate.petId, p_kind: candidate.kind, p_ref_key: candidate.refKey, p_due_on: candidate.dueOn, p_status: 'skip', p_message_text: null })
    });
    ok = response.ok;
  } catch { ok = false; }
  if (!ok) { button.disabled = false; msgCandidatesNote.textContent = '넘기지 못했어요. 다시 눌러 주세요.'; return; }
  msgCandidatesNote.textContent = '';
  reminderCandidates = reminderCandidates.filter((item) => item.key !== candidate.key); // 목록을 다시 못 불러와도 넘긴 건은 바로 빼 둔다
  renderTodaySchedule();
  msgRenderCandidates();
  await loadReminderCandidates();
  msgLoadHistory();
}

function msgRenderCandidates() {
  if (!msgCandidatesPanel) return;
  const isAdmin = currentProfile?.role === 'admin';
  msgCandidatesPanel.hidden = !isAdmin;
  if (!isAdmin) return;
  const ready = reminderCandidates.filter((candidate) => candidate.ready);
  msgCandidatesFailedNote.hidden = !msgCandidatesFailed;
  msgCandidatesEmpty.hidden = ready.length > 0;
  msgCandidatesList.replaceChildren(...ready.map((candidate) => {
    const item = document.createElement('article');
    item.className = 'msg-cand-item';
    const title = document.createElement('strong');
    title.textContent = `${candidate.petName} · ${candidate.productName}`;
    const text = document.createElement('p');
    text.className = 'msg-hint';
    const [, month, day] = candidate.dueOn.split('-').map(Number);
    text.textContent = `${MessagingCore.kindLabel(candidate.kind)} · 알림일 ${month}월 ${day}일${candidate.overdue ? ' (지났어요)' : ''}${candidate.kind === 'rebuy' ? ' · 광고로 볼 수 있어요' : ''}`;
    const actions = document.createElement('div');
    actions.className = 'msg-choices';
    const send = msgMakeChoice('알림 보내기', () => { msgOpenCandidate(candidate); window.scrollTo({ top: 0, behavior: 'smooth' }); }, 'msg-cand-send');
    const skip = msgMakeChoice('넘김', () => msgSkipCandidate(candidate, skip), 'msg-cand-skip');
    actions.append(send, skip);
    item.append(title, text, actions);
    return item;
  }));
}

document.querySelector('#dashboardNewAppointment').addEventListener('click', () => {
  const tasksNav = [...menuButtons].find((button) => button.dataset.view === 'tasks');
  tasksNav?.click();
  const dueDate = document.querySelector('#newTaskDueDate');
  if (!dueDate.value) dueDate.value = getLocalDate();
  document.querySelector('#ownerTaskForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
  document.querySelector('#newTaskTitle').focus();
});

// ---------- 데이터 백업(CSV 다운로드) ----------
// 새 라이브러리 없이(xlsx 멀티시트 불가) 데이터 종류마다 CSV 파일을 따로 내려받는 방식.
// 엑셀(Windows)에서 한글이 깨지지 않도록 UTF-8 BOM을 앞에 붙인다.
// 저장된 연락처가 앞자리(010) 없이 숫자만 들어있는 경우가 많아, 보기 좋게 하이픈을 넣어준다.
// 8자리면 010을 붙이고, 10자리면 맨 앞 0이 빠진 것으로 보고 채운다. 그 외 길이는 원래 숫자만 보여준다.
function formatPhone(phone) {
  if (!phone) return '';
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length === 8) return `010-${digits.slice(0, 4)}-${digits.slice(4)}`;
  if (digits.length === 10) return `0${digits.slice(0, 2)}-${digits.slice(2, 6)}-${digits.slice(6)}`;
  if (digits.length === 11) return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
  return digits;
}

function toCsvCell(value) {
  if (value === null || value === undefined) return '';
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function downloadCsv(filename, headers, rows) {
  const lines = [headers.map((h) => toCsvCell(h.label)).join(',')];
  rows.forEach((row) => lines.push(headers.map((h) => toCsvCell(h.get(row))).join(',')));
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

async function runBackup(button, build) {
  const includesPersonalInfo = button.id === 'backupOwnersPets' || button.id === 'backupVisits';
  if (includesPersonalInfo && !window.confirm('개인정보가 포함된 CSV 파일을 내려받습니다. 업무용 안전한 기기에서만 보관하세요. 계속할까요?')) return;
  const message = document.querySelector('#backupMessage');
  button.disabled = true;
  message.textContent = '내려받을 파일을 만드는 중...';
  try {
    await build();
    message.textContent = '다운로드가 시작됐습니다. 브라우저 다운로드 폴더를 확인하세요.';
  } catch (error) {
    message.textContent = `백업 파일을 만들지 못했습니다: ${error.message}`;
  } finally {
    button.disabled = false;
  }
}

document.querySelector('#backupSales').addEventListener('click', (event) => runBackup(event.target, async () => {
  const [legacy, saleItemRows] = await Promise.all([
    apiAll('sales_legacy?select=sold_on,product_name_raw,quantity,unit_price,amount,margin_rate&order=sold_on.asc'),
    apiAll('sale_items?select=quantity,unit_price,amount,products(name),sales(sold_at,status)&sales.status=eq.completed'),
  ]);
  const rows = [
    ...legacy.map((r) => ({ date: r.sold_on, name: r.product_name_raw, quantity: r.quantity, unit_price: r.unit_price, amount: r.amount, margin: r.margin_rate == null ? '' : `${(Number(r.margin_rate) * 100).toFixed(1)}%` })),
    ...saleItemRows.filter((r) => r.sales).map((r) => ({ date: r.sales.sold_at.slice(0, 10), name: r.products?.name || '—', quantity: r.quantity, unit_price: r.unit_price, amount: r.amount, margin: '' })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  downloadCsv(`매출내역_${getLocalDate()}.csv`, [
    { label: '일자', get: (r) => r.date },
    { label: '상품명', get: (r) => r.name },
    { label: '수량', get: (r) => r.quantity },
    { label: '단가', get: (r) => r.unit_price },
    { label: '금액', get: (r) => r.amount },
    { label: '마진율', get: (r) => r.margin },
  ], rows);
}));

document.querySelector('#backupOwnersPets').addEventListener('click', (event) => runBackup(event.target, async () => {
  const rows = await apiAll('pets?select=name,species,breed,sex,neutered,birth_date,last_visit_on,owner:owners(name,phone)&order=name.asc');
  downloadCsv(`고객_반려동물_${getLocalDate()}.csv`, [
    { label: '반려동물명', get: (r) => r.name },
    { label: '종류', get: (r) => petSpeciesLabel[r.species] || r.species },
    { label: '품종', get: (r) => r.breed },
    { label: '성별', get: (r) => petSexLabel[r.sex] || r.sex },
    { label: '중성화', get: (r) => (r.neutered === null ? '' : r.neutered ? 'O' : 'X') },
    { label: '생년월일', get: (r) => r.birth_date },
    { label: '마지막방문일', get: (r) => r.last_visit_on },
    { label: '보호자명', get: (r) => r.owner?.name },
    { label: '보호자연락처', get: (r) => formatPhone(r.owner?.phone) },
  ], rows);
}));

document.querySelector('#backupVisits').addEventListener('click', (event) => runBackup(event.target, async () => {
  const rows = await apiAll('pet_visits?select=visit_date,record,detail,pets(name,owner:owners(name))&order=visit_date.asc');
  downloadCsv(`접종_방문이력_${getLocalDate()}.csv`, [
    { label: '일자', get: (r) => r.visit_date },
    { label: '반려동물명', get: (r) => r.pets?.name },
    { label: '보호자명', get: (r) => r.pets?.owner?.name },
    { label: '진료기록', get: (r) => r.record },
    { label: '상세', get: (r) => r.detail },
  ], rows);
}));

document.querySelector('#backupProducts').addEventListener('click', (event) => runBackup(event.target, async () => {
  downloadCsv(`상품_재고_${getLocalDate()}.csv`, [
    { label: '코드', get: (r) => r.code },
    { label: '상품명', get: (r) => r.name },
    { label: '분류', get: (r) => r.product_categories?.name },
    { label: '판매가', get: (r) => r.sale_price },
    { label: '매입가', get: (r) => getProductCost(r)?.purchase_price },
    { label: '현재재고', get: (r) => r.track_stock ? (r.product_stock?.[0]?.quantity ?? 0) : '' },
  ], products);
}));

// 최근 30일 흐름을 날짜별로 더하되, 신규 판매 시스템(sales)에 그날 기록이 있으면 그걸 쓰고
// 없으면(아직 과거 데이터라) sales_legacy 값을 쓴다. 두 표를 더해서 이중 집계되는 일이 없게 한다.
function sumAmountByDate(salesRows, legacyRows) {
  const salesMap = new Map();
  salesRows.forEach((row) => {
    const date = row.sold_at.slice(0, 10);
    salesMap.set(date, (salesMap.get(date) || 0) + Number(row.total_amount || 0));
  });
  const legacyMap = new Map();
  legacyRows.forEach((row) => {
    legacyMap.set(row.sold_on, (legacyMap.get(row.sold_on) || 0) + Number(row.amount || 0));
  });
  return (date) => (salesMap.has(date) ? salesMap.get(date) : (legacyMap.get(date) || 0));
}

async function loadDashboardTrend() {
  if (currentProfile?.role !== 'admin') { dashboardTrendPanel.hidden = true; return; }
  const today = getLocalDate();
  const start = addDays(today, -29);
  const lastYearStart = sameDayPreviousYear(start);
  const lastYearEnd = sameDayPreviousYear(today);
  try {
    const [recentSales, recentLegacy, lastYearSales, lastYearLegacy] = await Promise.all([
      apiAll(`sales?select=sold_at,total_amount&status=eq.completed&sold_at=gte.${start}`),
      apiAll(`sales_legacy?select=sold_on,amount&sold_on=gte.${start}`),
      apiAll(`sales?select=sold_at,total_amount&status=eq.completed&sold_at=gte.${lastYearStart}&sold_at=lte.${lastYearEnd}`),
      apiAll(`sales_legacy?select=sold_on,amount&sold_on=gte.${lastYearStart}&sold_on=lte.${lastYearEnd}`),
    ]);
    const recentOf = sumAmountByDate(recentSales, recentLegacy);
    const lastYearOf = sumAmountByDate(lastYearSales, lastYearLegacy);
    const points = [];
    for (let i = 0; i < 30; i += 1) {
      const date = addDays(start, i);
      points.push({ date, current: recentOf(date), lastYear: lastYearOf(sameDayPreviousYear(date)) });
    }
    if (!points.some((p) => p.current || p.lastYear)) {
      dashboardTrendPanel.hidden = false;
      dashboardTrendChart.replaceChildren();
      dashboardTrendEmpty.hidden = false;
      return;
    }
    dashboardTrendPanel.hidden = false;
    dashboardTrendEmpty.hidden = true;
    dashboardTrendChart.innerHTML = renderDashboardTrendChart(points);
  } catch (error) {
    dashboardTrendPanel.hidden = true;
  }
}

function renderDashboardTrendChart(points) {
  const W = 820, H = 220, padL = 60, padR = 14, padT = 16, padB = 28;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const yMax = Math.max(...points.map((p) => Math.max(p.current, p.lastYear)), 10000) * 1.1;
  const x = (i) => padL + (i * plotW) / Math.max(points.length - 1, 1);
  const y = (v) => padT + plotH - (Math.min(v, yMax) / yMax) * plotH;

  const gridLines = [0, 0.5, 1].map((f) => {
    const v = yMax * f;
    return `<line x1="${padL}" y1="${y(v).toFixed(1)}" x2="${W - padR}" y2="${y(v).toFixed(1)}" class="trend-grid" />
      <text x="${padL - 8}" y="${(y(v) + 4).toFixed(1)}" class="trend-axis-label" text-anchor="end">${wonShort(v)}</text>`;
  }).join('');

  const pathFor = (key) => points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${x(i).toFixed(1)} ${y(p[key]).toFixed(1)}`).join(' ');
  const labelEvery = Math.ceil(points.length / 7);
  const xLabels = points.map((p, i) => (i % labelEvery === 0 || i === points.length - 1)
    ? `<text x="${x(i).toFixed(1)}" y="${H - 6}" class="trend-axis-label" text-anchor="middle">${Number(p.date.slice(5, 7))}/${Number(p.date.slice(8, 10))}</text>` : '').join('');

  return `<div class="sales-trend-chart dashboard-trend-chart">
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="최근 30일과 작년 같은 기간 매출 비교">
      ${gridLines}
      <path d="${pathFor('lastYear')}" class="trend-line-predicted" />
      <path d="${pathFor('current')}" class="trend-line-actual" />
      ${xLabels}
    </svg>
    <div class="trend-legend">
      <span><i class="trend-swatch actual"></i>최근 30일</span>
      <span><i class="trend-swatch predicted"></i>작년 같은 기간(점선)</span>
    </div>
  </div>`;
}

async function loadDashboard() {
  renderTodaySchedule();
  loadDashboardNews();
  loadDashboardTrend();
  let sales;
  try {
    sales = await apiAll('sales?select=sold_at,total_amount,status&status=eq.completed&order=sold_at.asc');
  } catch (error) {
    return;
  }
  const latestDay = getLocalDate();
  const latestMonth = latestDay?.slice(0, 7);
  const todaySales = sales.filter((sale) => sale.sold_at.slice(0, 10) === latestDay);
  const monthSales = sales.filter((sale) => sale.sold_at.startsWith(latestMonth));
  const todayTotal = todaySales.reduce((sum, sale) => sum + Number(sale.total_amount), 0);
  const monthTotal = monthSales.reduce((sum, sale) => sum + Number(sale.total_amount), 0);
  setDashboardValue(0, `${todayTotal.toLocaleString('ko-KR')}원`, `${latestDay} 오늘 기준`);
  setDashboardValue(1, `${todaySales.length}건`, `${latestDay} 오늘 기준`);
  if (currentProfile?.role !== 'admin' || !latestMonth) {
    setDashboardValue(2, '—', '관리자 전용 지표');
    setDashboardValue(3, '—', '관리자 전용 지표');
    return;
  }
  await showProfitCard(latestMonth);
  // 마진율 = (매출 - 원가) / 매출. 현재 월과 그 전달을 함께 계산해 증감을 보여줌
  const marginOfMonth = async (month, revenue) => {
    const [year, monthNumber] = month.split('-').map(Number);
    const nextMonth = `${year + (monthNumber === 12 ? 1 : 0)}-${String(monthNumber === 12 ? 1 : monthNumber + 1).padStart(2, '0')}-01`;
    const rows = await apiAll(`v_sale_items_profit?select=amount,cost_amount&status=eq.completed&sold_at=gte.${month}-01&sold_at=lt.${nextMonth}`);
    const itemTotal = rows.reduce((sum, item) => sum + Number(item.amount), 0);
    const costTotal = rows.reduce((sum, item) => sum + Number(item.cost_amount), 0);
    const base = itemTotal || revenue;
    return base > 0 ? ((base - costTotal) / base) * 100 : null;
  };
  try {
    const previousMonth = addDays(`${latestMonth}-01`, -1).slice(0, 7);
    const previousRevenue = sales.filter((sale) => sale.sold_at.startsWith(previousMonth)).reduce((sum, sale) => sum + Number(sale.total_amount), 0);
    const marginRate = await marginOfMonth(latestMonth, monthTotal);
    const previousRate = await marginOfMonth(previousMonth, previousRevenue);
    if (marginRate === null) { setDashboardValue(3, '—', `${latestMonth} 판매 기록 없음`); return; }
    const diff = previousRate === null ? '' : ` · 전월 대비 ${marginRate - previousRate >= 0 ? '+' : ''}${(marginRate - previousRate).toFixed(1)}%p`;
    setDashboardValue(3, `${marginRate.toFixed(1)}%`, `${latestMonth} 매출총이익률${diff}`);
  } catch (error) {
    setDashboardValue(3, '—', '원가 데이터 확인 필요');
  }
}

// 이번 달 매출총이익(매출 - 매입원가) = 판매 수익. 관리자만 원가 데이터를 볼 수 있어 admin 전용.
async function showProfitCard(latestMonth) {
  try {
    const [year, monthNumber] = latestMonth.split('-').map(Number);
    const nextMonth = `${year + (monthNumber === 12 ? 1 : 0)}-${String(monthNumber === 12 ? 1 : monthNumber + 1).padStart(2, '0')}-01`;
    const rows = await apiAll(`v_sale_items_profit?select=amount,cost_amount&status=eq.completed&sold_at=gte.${latestMonth}-01&sold_at=lt.${nextMonth}`);
    const profit = rows.reduce((sum, item) => sum + (Number(item.amount) - Number(item.cost_amount)), 0);
    const costWarning = rows.some((row) => Number(row.amount) > 0 && Number(row.cost_amount) <= 0) ? ' · 원가 0원 품목 포함 · 매입 기록 확인 필요' : '';
    setDashboardValue(2, `${profit.toLocaleString('ko-KR')}원`, `${latestMonth} 매출총이익(매출-매입원가)${costWarning}`);
  } catch (error) {
    setDashboardValue(2, '—', '원가 데이터 확인 필요');
  }
}

async function refreshProductsAfterSale() {
  try {
    products = await apiAll('products?select=id,code,name,sale_price,track_stock,supplier_id,product_stock(quantity),product_costs(purchase_price,updated_at,list_price,supplier_name_raw),product_categories(name)&order=code');
  } catch {
    throw new Error('최신 재고 정보를 불러오지 못했습니다.');
  }
  if (currentProfile?.role === 'admin') {
    await loadInventoryMovements();
    prepareInventoryLedger();
  } else {
    renderProducts(productSearch.value);
  }
}

function renderSale() {
  const rows = document.querySelector('#saleRows');
  const total = saleItems.reduce((sum, item) => sum + item.sale_price * item.quantity, 0);
  rows.replaceChildren(...saleItems.map((item, index) => {
    const row = document.createElement('tr');
    const nameCell = document.createElement('td');
    nameCell.textContent = item.name;
    if (item.unitCostOverride != null) {
      const note = document.createElement('small');
      note.className = 'sale-cost-note';
      note.textContent = `원가 수정: ${Number(item.unitCostOverride).toLocaleString('ko-KR')}원`;
      nameCell.append(note);
    }
    row.append(nameCell);
    [countText(item.quantity), `${(item.sale_price * item.quantity).toLocaleString('ko-KR')}원`, item.petLabel || '—'].forEach((value) => {
      const cell = document.createElement('td'); cell.textContent = value; row.append(cell);
    });
    const removeCell = document.createElement('td');
    const removeButton = document.createElement('button');
    removeButton.textContent = '삭제';
    removeButton.addEventListener('click', () => { saleItems.splice(index, 1); renderSale(); });
    removeCell.append(removeButton); row.append(removeCell); return row;
  }));
  document.querySelector('#saleTableWrap').hidden = saleItems.length === 0;
  document.querySelector('#saleFooter').hidden = saleItems.length === 0 && salePanelMode !== 'pet'; // 반려동물 모드에서는 진료기록만 저장할 수 있게 항상 보인다
  syncSaleVisitAuto();
  if (saleAdPanel) saleAdPanel.hidden = saleItems.length === 0;
  document.querySelector('#saleTotal').textContent = `합계 ${total.toLocaleString('ko-KR')}원`;
  const saleMsg = document.querySelector('#saleMessage');
  if (saleMsg && saleItems.length > 0 && /상품을 선택해|판매 목록을 비웠습니다|담으세요|^$/.test(saleMsg.textContent.trim())) {
    saleMsg.textContent = salePanelMode === 'pet'
      ? '담은 상품과 결제 수단을 확인한 뒤 오른쪽 [저장하기]를 누르세요.'
      : '담은 상품과 결제 수단을 확인한 뒤 오른쪽 [판매 등록]을 누르세요.';
  }
  renderSaleDue();
}

// ---------- 판매 화면: 다음 알림일·처음 정하기·수신 동의 (관리자 전용, 알림 3단계) ----------
function saleDueKey(petId, productId) { return `${petId}:${productId}`; }

async function ensureSaleRules() {
  if (saleRulesLoaded || saleRulesLoading || currentProfile?.role !== 'admin') return;
  saleRulesLoading = true;
  saleRulesTried = true;
  try {
    const response = await api('reminder_rules?select=product_id,kind,interval_days,lead_days&product_id=not.is.null');
    if (response.ok) {
      saleRules = new Map((await response.json()).map((rule) => [rule.product_id, rule]));
      saleRulesLoaded = true;
    }
  } catch { /* 불러오지 못해도 판매 등록은 그대로 된다 */ }
  saleRulesLoading = false;
  renderSaleDue();
}

function saleDueAppend(parent, tag, className, text) {
  const element = document.createElement(tag);
  element.className = className;
  if (text !== undefined) element.textContent = text;
  parent.append(element);
  return element;
}

async function saveSaleRule(key, productId, kind, intervalDays) {
  const busyKey = `r:${productId}`;
  if (saleDueBusy.has(busyKey)) return; // 연타해도 한 번만 저장한다
  saleDueBusy.add(busyKey);
  try {
    const ok = await msgSaveRule({ productId, kind, intervalDays, leadDays: MessagingCore.DEFAULT_LEAD_DAYS });
    if (ok) {
      saleRules.set(productId, { product_id: productId, kind, interval_days: intervalDays, lead_days: MessagingCore.DEFAULT_LEAD_DAYS });
      saleDueNotes.delete(key);
      saleDueOpenCustom.delete(productId);
    } else saleDueNotes.set(key, '저장하지 못했어요. 다시 눌러 주세요.');
  } finally { saleDueBusy.delete(busyKey); }
  renderSaleDue();
}

function buildSaleDueBlock(key, petId, productId, quantity, item) {
  const block = document.createElement('article');
  block.className = 'sale-due-item';
  block.dataset.petId = petId;
  block.dataset.productId = productId;
  saleDueAppend(block, 'strong', 'sale-due-name', `${item.name} · ${item.petLabel}`);
  const soldOn = saleDate.value;
  const rule = saleRules.get(productId);
  const state = saleDue.get(key);
  const text = saleDueAppend(block, 'p', 'sale-due-text');
  const actions = saleDueAppend(block, 'div', 'msg-choices sale-due-actions');
  const note = saleDueAppend(block, 'p', 'msg-hint sale-due-note', saleDueNotes.get(key) || '');
  const addNone = () => actions.append(msgMakeChoice('알림 안 함', () => { saleDue.set(key, { mode: 'none', dueOn: null }); renderSaleDue(); }, 'sale-due-none'));
  if (state && state.mode === 'none') {
    text.textContent = '이 상품은 알림을 보내지 않아요.';
    actions.append(msgMakeChoice('다시 정하기', () => { saleDue.delete(key); renderSaleDue(); }, 'sale-due-reset'));
    return block;
  }
  if (!rule) {
    text.textContent = '이 상품 1개로 며칠 쓰나요? 한 번 정해 두면 다음부터 자동으로 계산해요.';
    MessagingCore.UNIT_DAY_PRESETS.forEach((days) => {
      const button = msgMakeChoice(`${days}일`, () => saveSaleRule(key, productId, 'rebuy', days), 'sale-due-unit');
      button.dataset.days = String(days);
      actions.append(button);
    });
    actions.append(msgMakeChoice('직접 입력', () => { saleDueOpenCustom.add(productId); renderSaleDue(); }, 'sale-due-custom'));
    saleDueAppend(block, 'p', 'msg-hint', '접종처럼 정해진 간격이면:');
    const fixed = saleDueAppend(block, 'div', 'msg-choices sale-due-actions');
    MessagingCore.FIXED_PRESETS.forEach((preset) => {
      const button = msgMakeChoice(preset.label, () => saveSaleRule(key, productId, 'vaccine', preset.days), 'sale-due-fixed');
      button.dataset.days = String(preset.days);
      fixed.append(button);
    });
    if (saleDueOpenCustom.has(productId)) {
      const row = saleDueAppend(block, 'div', 'sale-due-custom-row');
      const input = document.createElement('input');
      input.type = 'text'; input.inputMode = 'numeric'; input.maxLength = 4; input.autocomplete = 'off';
      input.className = 'sale-due-custom-input'; input.placeholder = '며칠';
      row.append('이 상품 1개로 ', input, ' 일 ');
      row.append(msgMakeChoice('확인', () => {
        const parsed = MessagingCore.parseRuleInput({ intervalText: input.value, leadText: '' });
        if (!parsed.ok || parsed.intervalDays === null) { note.textContent = parsed.ok ? '며칠인지 숫자를 넣어 주세요.' : parsed.error; return; }
        saveSaleRule(key, productId, 'rebuy', parsed.intervalDays);
      }, 'sale-due-custom-ok'));
    }
    addNone();
    return block;
  }
  // 규칙이 있는 상품: 다음 알림일을 자동 계산하고 고칠 수 있다.
  const auto = MessagingCore.calcNextDue({ kind: rule.kind, intervalDays: rule.interval_days, quantity, soldOn });
  let dueOn = '';
  if (state && state.mode === 'manual') { dueOn = state.dueOn; text.textContent = '날짜를 직접 정했어요.'; }
  else if (auto.ok) {
    dueOn = auto.dueOn;
    text.textContent = `다음 알림일: ${MessagingCore.nextDueText({ kind: rule.kind, intervalDays: rule.interval_days, quantity, soldOn })}`;
  } else text.textContent = auto.reason === 'too-far' ? '계산한 날짜가 너무 멀어요. 날짜를 직접 골라 주세요.' : '날짜를 계산하지 못했어요. 날짜를 직접 골라 주세요.';
  const dateInput = document.createElement('input');
  dateInput.type = 'date';
  dateInput.className = 'sale-due-date';
  dateInput.min = soldOn;
  dateInput.max = MessagingCore.addDays(soldOn, MessagingCore.MAX_NEXT_DUE_DAYS);
  dateInput.value = dueOn;
  dateInput.setAttribute('aria-label', `${item.name} 다음 알림일`);
  dateInput.addEventListener('change', () => {
    const value = dateInput.value;
    if (!value || value < dateInput.min || value > dateInput.max) { note.textContent = '판매일 이후의 날짜를 골라 주세요.'; dateInput.value = dueOn; return; }
    saleDue.set(key, { mode: 'manual', dueOn: value });
    saleDueNotes.delete(key);
    renderSaleDue();
  });
  const dateLabel = document.createElement('label');
  dateLabel.className = 'sale-due-date-label';
  dateLabel.append('날짜 고치기 ', dateInput);
  actions.append(dateLabel);
  if (rule.kind === 'vaccine') {
    MessagingCore.FIXED_PRESETS.forEach((preset) => {
      const button = msgMakeChoice(`${preset.label} 후`, () => { saleDue.set(key, { mode: 'manual', dueOn: MessagingCore.addDays(soldOn, preset.days) }); saleDueNotes.delete(key); renderSaleDue(); }, 'sale-due-fixed');
      button.dataset.days = String(preset.days);
      actions.append(button);
    });
  }
  addNone();
  return block;
}

function renderSaleDue() {
  const sums = MessagingCore.sumQuantity(saleItems.map((item) => ({ productId: item.id, petId: item.petId, quantity: item.quantity })));
  [...saleDue.keys()].forEach((key) => { if (!sums.has(key)) saleDue.delete(key); });
  [...saleDueNotes.keys()].forEach((key) => { if (!sums.has(key)) saleDueNotes.delete(key); });
  if (currentProfile?.role !== 'admin' || sums.size === 0) { saleNextDue.hidden = true; saleNextDue.replaceChildren(); return; }
  saleNextDue.hidden = false;
  if (!saleRulesLoaded) {
    const wait = document.createElement('p');
    wait.className = 'msg-hint';
    wait.textContent = saleRulesTried && !saleRulesLoading ? '알림 설정을 불러오지 못했어요. 판매는 그대로 등록할 수 있어요.' : '알림 설정을 불러오는 중이에요…';
    saleNextDue.replaceChildren(wait);
    if (!saleRulesTried && !saleRulesLoading) ensureSaleRules();
    return;
  }
  const soldOn = saleDate.value;
  const max = soldOn ? MessagingCore.addDays(soldOn, MessagingCore.MAX_NEXT_DUE_DAYS) : '';
  const blocks = [];
  const title = document.createElement('h3');
  title.className = 'msg-history-sub';
  title.textContent = '다음 알림일 (반려동물에게 팔 때만 나와요)';
  blocks.push(title);
  sums.forEach((quantity, key) => {
    const [petId, productId] = key.split(':').map(Number);
    const item = saleItems.find((row) => row.id === productId && row.petId === petId);
    if (!item) return;
    const state = saleDue.get(key);
    if (state && state.mode === 'manual' && soldOn && (state.dueOn < soldOn || state.dueOn > max)) {
      saleDue.delete(key);
      saleDueNotes.set(key, '판매일이 바뀌어 날짜를 다시 계산했어요.');
    }
    blocks.push(buildSaleDueBlock(key, petId, productId, quantity, item));
  });
  saleNextDue.replaceChildren(...blocks);
}

// 판매가 성공한 뒤 저장할 다음 알림일 목록(알림 안 함·규칙 없음은 뺀다)
function collectSaleNextDue(soldOn) {
  const jobs = [];
  if (currentProfile?.role !== 'admin' || !saleRulesLoaded) return jobs;
  MessagingCore.sumQuantity(saleItems.map((item) => ({ productId: item.id, petId: item.petId, quantity: item.quantity }))).forEach((quantity, key) => {
    const state = saleDue.get(key);
    if (state && state.mode === 'none') return;
    const [petId, productId] = key.split(':').map(Number);
    const rule = saleRules.get(productId);
    if (!rule) return;
    if (state && state.mode === 'manual') { jobs.push({ petId, productId, dueOn: state.dueOn, source: 'manual' }); return; }
    const auto = MessagingCore.calcNextDue({ kind: rule.kind, intervalDays: rule.interval_days, quantity, soldOn });
    if (auto.ok) jobs.push({ petId, productId, dueOn: auto.dueOn, source: 'auto' });
  });
  return jobs;
}

// 판매 결과를 바꾸지 않는다: 실패해도 던지지 않고 개수만 돌려준다.
async function saveSaleNextDue(jobs, soldOn) {
  let failed = 0;
  for (const job of jobs) {
    try {
      const response = await api('rpc/rpc_set_next_due', { method: 'POST', body: JSON.stringify({ p_pet_id: job.petId, p_product_id: job.productId, p_due_on: job.dueOn, p_sold_on: soldOn, p_source: job.source }) });
      if (!response.ok) failed += 1;
    } catch { failed += 1; }
  }
  return { saved: jobs.length - failed, failed };
}

function renderSaleConsent() {
  const pref = saleConsentPref;
  saleConsentCheck.checked = Boolean(pref && pref.status === 'consented');
  saleConsentCheck.disabled = saleConsentSaving || saleConsentOwner === null || Boolean(pref && pref.status === 'optout');
  saleConsentStatus.textContent = MessagingCore.prefLabel(pref) + (pref && pref.status === 'optout' ? ' 바꾸려면 메시지 발송 화면에서 고쳐 주세요.' : '');
}

async function updateSaleConsent() {
  const version = ++saleConsentRequest;
  saleConsentOwner = null;
  saleConsentPref = null;
  const label = salePetSearch.value.trim();
  const petId = label ? salePetDirectory.get(label) : null;
  if (currentProfile?.role !== 'admin' || !petId) { saleConsent.hidden = true; return; }
  saleConsent.hidden = false;
  saleConsentCheck.checked = false;
  saleConsentCheck.disabled = true;
  saleConsentStatus.textContent = '확인하는 중이에요…';
  try {
    const ownerResponse = await api(`pets?select=owner_id&id=eq.${petId}`);
    const owner = ownerResponse.ok ? (await ownerResponse.json())[0] : null;
    if (version !== saleConsentRequest) return;
    if (!owner) throw new Error('owner');
    const prefResponse = await api(`owner_reminder_pref?select=status,status_on,method&owner_id=eq.${owner.owner_id}`);
    if (!prefResponse.ok) throw new Error('pref');
    const pref = (await prefResponse.json())[0] || null;
    if (version !== saleConsentRequest) return; // 그 사이 다른 반려동물을 골랐으면 늦게 온 응답은 버린다
    saleConsentOwner = owner.owner_id;
    saleConsentPref = pref;
    renderSaleConsent();
  } catch {
    if (version === saleConsentRequest) saleConsentStatus.textContent = '확인하지 못했어요. 반려동물을 다시 골라 주세요.';
  }
}

saleConsentCheck.addEventListener('change', async () => {
  const owner = saleConsentOwner;
  if (owner === null || saleConsentSaving) return;
  const want = saleConsentCheck.checked;
  saleConsentSaving = true;
  saleConsentCheck.disabled = true;
  let ok = false;
  try {
    const response = await api('rpc/rpc_set_reminder_pref', { method: 'POST', body: JSON.stringify({ p_owner_id: owner, p_status: want ? 'consented' : null, p_method: want ? '구두' : null, p_note: null }) });
    ok = response.ok;
  } catch { ok = false; }
  saleConsentSaving = false;
  if (owner !== saleConsentOwner) { renderSaleConsent(); return; } // 저장하는 사이 다른 반려동물로 바뀌었으면 결과는 반영하지 않고, 새 반려동물 체크 칸만 풀어 준다
  if (ok) saleConsentPref = want ? { status: 'consented', status_on: getLocalDate(), method: '구두' } : null;
  renderSaleConsent();
  if (!ok) saleConsentStatus.textContent = '저장하지 못했어요. 다시 눌러 주세요.';
});

saleDate.addEventListener('change', renderSaleDue);

function prepareSales() {
  closeProductQuickAdd();
  saleProductSearch.disabled = false;
  saleProductMicButton.disabled = !saleProductRecognition;
  saleProductValue.value = '';
  saleProductSearch.value = '';
  setSaleProductHint('상품명·코드·초성을 입력하거나 입력창을 눌러 추천 상품을 확인하세요.');
  setSaleUnitCost(null);
  document.querySelector('#saleQuantity').disabled = false;
  document.querySelector('#salePrice').disabled = false;
  saleDate.disabled = false;
  saleDate.max = getLocalDate();
  saleDate.value = getLocalDate();
  document.querySelector('#addSaleItem').disabled = false;
  document.querySelector('#saleMessage').textContent = '상품을 선택해 판매 목록에 담으세요.';
  salePetSearch.disabled = false;
  salePetNewButton.disabled = false;
  salePetSearch.value = '';
  salePetId.value = '';
  loadSalePetOptions();
}

function preparePetSearch() {
  petSearchInput.disabled = false;
  petSearchButton.disabled = false;
  petMicButton.disabled = !petRecognition;
  petSearchHint.hidden = true;
  petSearchMessage.textContent = '';
  newPetToggle.disabled = false;
  petSaleNoPetButton.disabled = false;
  petShowAllButton.disabled = false;
  petShowAllButton.hidden = false;
}

// 검색 결과 목록과 전체보기 목록이 같은 모양(이름/종류/품종/마지막 방문일/보호자/상세보기)을 쓰므로 행 생성을 공용화.
function buildPetListRow(pet) {
  const row = document.createElement('tr');
  [pet.name, petSpeciesLabel[pet.species] || pet.species, pet.breed || '—', pet.last_visit_on || '—', pet.owner?.name || '—'].forEach((value) => {
    const cell = document.createElement('td'); cell.textContent = value; row.append(cell);
  });
  const actionCell = document.createElement('td');
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'pet-candidate-select'; button.textContent = '상세보기';
  button.addEventListener('click', () => showPetDetail(pet.id));
  actionCell.append(button);
  row.append(actionCell);
  return row;
}

let allPetsCache = null;
async function loadAllPets() {
  if (!allPetsCache) {
    allPetsCache = await apiAll('pets?select=id,name,species,breed,sex,neutered,birth_date,last_visit_on,owner:owners(name)&order=name.asc');
  }
  return allPetsCache;
}

async function togglePetAllList() {
  const show = petAllListWrap.hidden;
  petAllListWrap.hidden = !show;
  petShowAllButton.textContent = show ? '전체보기 닫기' : '전체보기';
  if (show && !allPetsCache) {
    try {
      renderPetAllList(await loadAllPets());
    } catch (error) {
      petAllListMessage.hidden = false;
      petAllListTableWrap.hidden = true;
      petAllListMessage.textContent = '전체 목록을 불러오지 못했습니다.';
    }
  }
}

function renderPetAllList(pets) {
  if (!pets.length) {
    petAllListMessage.hidden = false;
    petAllListTableWrap.hidden = true;
    petAllListMessage.textContent = '등록된 반려동물이 없습니다.';
    return;
  }
  petAllListMessage.hidden = true;
  petAllListTableWrap.hidden = false;
  petAllListRows.replaceChildren(...pets.map(buildPetListRow));
}

// 이름을 다 말하지 않아도(외자·초성만 입력해도) 찾을 수 있도록, 상품 검색과 같은 방식으로 전체 목록을 직접 매칭한다.
async function searchPets(name) {
  petDetailRequestVersion += 1;
  selectedPetId = null;
  petDetailPanel.hidden = true;
  if (salePanelMode === 'pet' && saleItems.length === 0) closeSalePanel();
  const query = name.trim();
  if (!query) { petSearchMessage.textContent = '이름을 입력하거나 말해 주세요.'; return; }
  petSearchMessage.textContent = '검색 중...';
  try {
    const pets = await loadAllPets();
    renderPetCandidates(pets.filter((pet) => matchesKoreanText(pet.name, query) || matchesKoreanText(pet.owner?.name || '', query)));
  } catch (error) {
    petSearchMessage.textContent = '검색에 실패했습니다.';
    petCandidatesWrap.hidden = true;
  }
}

function renderPetCandidates(results) {
  if (!results.length) {
    petCandidatesWrap.hidden = true;
    petSearchMessage.textContent = '일치하는 반려동물을 찾지 못했습니다. 이름을 다시 확인해 주세요.';
    return;
  }
  petSearchMessage.textContent = `${results.length}건을 찾았습니다. 하나를 선택하세요.`;
  petCandidatesWrap.hidden = false;
  petCandidateRows.replaceChildren(...results.map(buildPetListRow));
}

async function showPetDetail(petId) {
  const requestVersion = ++petDetailRequestVersion;
  selectedPetId = petId;
  petSearchMessage.textContent = '불러오는 중...';
  petDetailPanel.hidden = true;
  // 상세 화면이 바로 보이도록, 상세보기를 누른 목록(검색 결과·전체보기)은 접어둔다.
  petCandidatesWrap.hidden = true;
  petAllListWrap.hidden = true;
  petShowAllButton.textContent = '전체보기';
  try {
    const [detailResponse, visitResponse, purchaseResponse] = await Promise.all([
      api('rpc/rpc_get_pet_detail', { method: 'POST', body: JSON.stringify({ p_pet_id: petId }) }),
      api(`pet_visits?select=visit_date,record,detail&pet_id=eq.${petId}&order=visit_date.desc.nullslast`),
      api(`sale_items?select=quantity,amount,products(name),sales(sold_at)&pet_id=eq.${petId}`)
    ]);
    if (!detailResponse.ok) throw new Error('상세 정보를 불러오지 못했습니다.');
    const [detail] = await detailResponse.json();
    if (!detail) throw new Error('상세 정보를 찾지 못했습니다.');
    const purchases = purchaseResponse.ok ? await purchaseResponse.json() : [];
    const visits = visitResponse.ok ? await visitResponse.json() : [];
    if (requestVersion !== petDetailRequestVersion) return;
    purchases.sort((a, b) => (b.sales?.sold_at || '').localeCompare(a.sales?.sold_at || ''));
    renderPetDetail(detail, visits, purchases);
    openSalePanelForPet(petId, detail);
    loadPetOwnerPurchases(petId);
    const unavailable = [];
    if (!purchaseResponse.ok) {
      petPurchaseEmpty.textContent = '구매 이력을 불러오지 못했습니다. 반려동물을 다시 선택해 확인해 주세요.';
      petPurchaseEmpty.hidden = false;
      unavailable.push('구매 이력');
    }
    if (!visitResponse.ok) {
      document.querySelector('#petTimelineEmpty').textContent = '진료 기록을 불러오지 못했습니다. 반려동물을 다시 선택해 확인해 주세요.';
      document.querySelector('#petTimelineEmpty').hidden = false;
      unavailable.push('방문 기록');
    }
    petSearchMessage.textContent = unavailable.length
      ? `${unavailable.join('·')}을 불러오지 못했습니다. 기록이 없는 것은 아니니 다시 조회해 주세요.`
      : '';
  } catch (error) {
    if (requestVersion !== petDetailRequestVersion) return;
    selectedPetId = null;
    petSearchMessage.textContent = error.message;
  }
}

// 접종·구충제처럼 "접종기록" 칸에 넣을 만한 항목을 가려내는 키워드.
// 완벽한 분류는 아니고(원본 데이터에 구분 칼럼이 없음), 많이 쓰이는 접종·구충 제품명 기준.
const VACCINE_KEYWORDS = [
  '백신', '접종', '넥스가드', '브라벡토', '하트가드', '프론트라인', '레볼루션', '애드보킷',
  '심장사상충', '구충', '광견', '래비신', '종합', '코로나', '파보', '켄넬코프', '하트프론',
  '노비박', '리컴비텍', '심페리카', '크레델리오', '플루도기', '하트캅', '하트원',
];
function isVaccineText(text) {
  return VACCINE_KEYWORDS.some((kw) => text.includes(kw));
}

// 보호자 연락처는 DB에 숫자만 저장된 기존 자료가 많다. 휴대전화로 판단되는 값만 읽기 쉬운
// 형식으로 보여주고, 지역번호·해외 번호처럼 확신할 수 없는 값은 원문을 그대로 둔다.
function formatOwnerPhone(phone) {
  const raw = String(phone ?? '').trim();
  if (!raw) return '—';
  const digits = raw.replace(/\D/g, '');
  const mobile = digits.startsWith('8210') ? `0${digits.slice(2)}`
    : (digits.startsWith('10') && digits.length === 10 ? `0${digits}` : digits);
  if (!/^01[016789]\d{7,8}$/.test(mobile)) return raw;
  if (mobile.length === 11) return `${mobile.slice(0, 3)}-${mobile.slice(3, 7)}-${mobile.slice(7)}`;
  if (mobile.length === 10) return `${mobile.slice(0, 3)}-${mobile.slice(3, 6)}-${mobile.slice(6)}`;
  return raw;
}

// 현재 상세 조회가 이미 안전하게 돌려주는 지역명만 표시한다. 스키마를 추정해 추가 조회하지 않는다.
function getOwnerRegion(detail) {
  return ['owner_region', 'owner_area', 'owner_district']
    .map((key) => String(detail?.[key] ?? '').trim())
    .find(Boolean) || '';
}

// 날짜가 있는 방문·접종 이력과, 날짜 없이 메모로만 남은 옛 진료기록을 한 화면에 합쳐서
// 날짜별로 진료기록/접종기록 두 칸에 나눠 담은 표로 보여준다. notes는 여러 방문이 이어붙은
// 메모라서 날짜 있는 기록과 내용이 겹치는 줄은 빼고, 없는 줄만 "날짜 미상"으로 추가한다.
function renderPetTimeline(visits, notes) {
  const normalize = (s) => (s || '').replace(/[\s/]+/g, '');
  // 한쪽이 다른 쪽을 포함해도, 거의 같은 길이일 때만 "중복"으로 본다 — 접종·몸무게처럼
  // 방문 기록에 없는 내용이 메모 뒤에 덧붙은 경우(길이 차이가 큼)는 중복이 아니라 추가 정보다.
  const isRedundant = (a, b) => {
    if (!a || !b) return false;
    const shorter = a.length <= b.length ? a : b;
    const longer = a.length <= b.length ? b : a;
    return longer.includes(shorter) && shorter.length / longer.length > 0.7;
  };
  const visitTexts = visits.map((v) => normalize(`${v.record || ''}${v.detail || ''}`)).filter(Boolean);
  const dated = visits.map((v) => ({ date: v.visit_date, text: [v.record, v.detail].filter(Boolean).join(' / ') }));
  const noteLines = (notes || '').split('|').map((line) => line.trim()).filter(Boolean);
  const extra = noteLines
    .filter((line) => !visitTexts.some((vt) => isRedundant(vt, normalize(line))))
    .map((line) => ({ date: null, text: line }));
  const entries = [...dated, ...extra].filter((e) => e.text);

  if (!entries.length) {
    petTimeline.replaceChildren();
    petTimelineEmpty.hidden = false;
    return;
  }
  petTimelineEmpty.hidden = true;

  // 같은 날짜(또는 날짜 미상)의 기록을 한 행으로 모으고, 진료/접종 칸으로 나눠 담는다.
  const rowOf = new Map();
  entries.forEach((entry) => {
    const key = entry.date || '';
    if (!rowOf.has(key)) rowOf.set(key, { date: entry.date, treatment: [], vaccine: [] });
    const row = rowOf.get(key);
    (isVaccineText(entry.text) ? row.vaccine : row.treatment).push(entry.text);
  });
  const rows = [...rowOf.values()].sort((a, b) => {
    if (!a.date && !b.date) return 0;
    if (!a.date) return 1;
    if (!b.date) return -1;
    return b.date.localeCompare(a.date);
  });

  petTimeline.replaceChildren(...rows.map((row) => {
    const tr = document.createElement('tr');
    const dateCell = document.createElement('td');
    dateCell.className = 'pet-timeline-date';
    dateCell.textContent = row.date || '날짜 미상';
    const treatmentCell = document.createElement('td');
    treatmentCell.className = 'pet-timeline-care';
    treatmentCell.textContent = row.treatment.join(' · ') || '—';
    if (!row.treatment.length) treatmentCell.classList.add('is-empty');
    const vaccineCell = document.createElement('td');
    vaccineCell.className = 'pet-timeline-vaccine';
    vaccineCell.textContent = row.vaccine.join(' · ') || '—';
    if (!row.vaccine.length) vaccineCell.classList.add('is-empty');
    tr.append(dateCell, treatmentCell, vaccineCell);
    return tr;
  }));
}

function renderPetDetail(detail, visits, purchases = []) {
  petDetailPanel.hidden = false;
  petDetailPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  petDetailName.textContent = `${detail.pet_name} (${petSpeciesLabel[detail.species] || detail.species}${detail.breed ? ' · ' + detail.breed : ''})`;
  const ownerRegion = getOwnerRegion(detail);
  const fields = [
    ['보호자', detail.owner_name || '—'],
    ['연락처', formatOwnerPhone(detail.owner_phone)],
    ...(ownerRegion ? [['지역', ownerRegion]] : []),
    ['성별', `${petSexLabel[detail.sex] || '미상'}${detail.neutered ? ' (중성화)' : ''}`],
    ['생년월일', detail.birth_date || '—'],
    ['체중', detail.weight_kg ? `${detail.weight_kg}kg` : '—'],
    ['털색', detail.coat_color || '—'],
    ['마지막 방문일', detail.last_visit_on || '—']
  ];
  petDetailInfo.replaceChildren(...fields.map(([label, value]) => {
    const div = document.createElement('div');
    const labelSpan = document.createElement('span'); labelSpan.textContent = label;
    const valueTag = document.createElement('b'); valueTag.textContent = value;
    div.append(labelSpan, valueTag);
    return div;
  }));
  petTimelineEmpty.textContent = '진료 기록이 없습니다.';
  renderPetTimeline(visits, detail.notes);
  renderPetPurchases(purchases);
}

function renderPetPurchases(purchases) {
  petPurchaseEmpty.textContent = '구매 이력이 없습니다. (과거 판매 데이터는 반려동물과 연결돼 있지 않습니다)';
  if (!purchases.length) {
    petPurchaseRows.replaceChildren();
    petPurchaseEmpty.hidden = false;
  } else {
    petPurchaseEmpty.hidden = true;
    petPurchaseRows.replaceChildren(...purchases.map((row) => {
      const tr = document.createElement('tr');
      [row.sales?.sold_at?.slice(0, 10) || '—', row.products?.name || '—', row.quantity, `${Math.round(row.amount).toLocaleString('ko-KR')}원`].forEach((value) => {
        const cell = document.createElement('td'); cell.textContent = value; tr.append(cell);
      });
      return tr;
    }));
  }
}

// 반려동물 구매 이력을 다시 읽는다(판매 저장 직후 갱신용). 실패하면 화면의 기존 내용을 그대로 둔다.
async function refreshPetPurchases(petId) {
  try {
    const rows = await apiAll(`sale_items?select=quantity,amount,products(name),sales(sold_at)&pet_id=eq.${petId}`);
    if (petId !== selectedPetId) return;
    rows.sort((a, b) => (b.sales?.sold_at || '').localeCompare(a.sales?.sold_at || ''));
    renderPetPurchases(rows);
  } catch { /* 이력 새로고침 실패는 판매 결과에 영향이 없다 */ }
}

// 보호자가 반려동물 없이 산 내역(판매 저장 때 손님으로 연결한 것). 없거나 읽지 못하면 구역을 숨긴다.
const petOwnerPurchaseSection = document.querySelector('#petOwnerPurchaseSection');
const petOwnerPurchaseRows = document.querySelector('#petOwnerPurchaseRows');
let petOwnerPurchaseVersion = 0;
async function loadPetOwnerPurchases(petId) {
  const version = ++petOwnerPurchaseVersion;
  petOwnerPurchaseSection.hidden = true;
  petOwnerPurchaseRows.replaceChildren();
  try {
    const directory = await loadOwnerDirectory();
    const owner = directory.find((item) => item.pets.some((pet) => pet.id === petId));
    if (!owner) return;
    const links = await apiAll(`sale_customers?select=sales(sold_at,sale_items(quantity,amount,products(name)))&owner_id=eq.${owner.id}`);
    if (version !== petOwnerPurchaseVersion || petId !== selectedPetId) return;
    const rows = [];
    links.forEach((link) => (link.sales?.sale_items || []).forEach((item) => rows.push({ sold_at: link.sales.sold_at, ...item })));
    if (!rows.length) return;
    rows.sort((a, b) => (b.sold_at || '').localeCompare(a.sold_at || ''));
    petOwnerPurchaseRows.replaceChildren(...rows.map((row) => {
      const tr = document.createElement('tr');
      [row.sold_at?.slice(0, 10) || '—', row.products?.name || '—', row.quantity, `${Math.round(row.amount).toLocaleString('ko-KR')}원`].forEach((value) => {
        const cell = document.createElement('td'); cell.textContent = value; tr.append(cell);
      });
      return tr;
    }));
    petOwnerPurchaseSection.hidden = false;
  } catch { /* 손님 연결 표가 아직 없거나 읽지 못하면 이 구역은 보여 주지 않는다 */ }
}

// 판매 관리의 상품 선택(초성 검색 + 클릭형 추천 목록)과 똑같은 방식을 입고 관리에도 적용.
// 장년층 사용자가 정확한 이름을 다 타이핑하지 않아도, 초성 몇 글자나 클릭만으로 고를 수 있게 한다.
let activePurchaseSuggestionIndex = -1;

function closePurchaseSuggestions() {
  activePurchaseSuggestionIndex = -1;
  purchaseProductSuggestions.hidden = true;
  purchaseProductSearch.setAttribute('aria-expanded', 'false');
  purchaseProductSearch.removeAttribute('aria-activedescendant');
}

async function selectPurchaseProduct(product) {
  if (purchaseProductValue.value !== product.code) purchaseUnitCost.value = '';
  purchaseProductValue.value = product.code;
  purchaseProductSearch.value = product.name;
  purchaseProductHint.textContent = product.track_stock
    ? `${product.code} · 현재 재고 ${product.product_stock?.[0]?.quantity ?? '—'}개`
    : `${product.code} · 처음 입고하는 상품입니다`;
  closePurchaseSuggestions();
  rememberProduct(product);
  purchaseQuantity.focus();
  purchaseQuantity.select();
  if (!purchaseUnitCost.value) {
    try {
      const rows = await apiAll(`purchase_items?select=unit_cost,purchased_at&product_id=eq.${product.id}&order=purchased_at.desc&limit=1`);
      if (purchaseProductValue.value === product.code && rows[0] && !purchaseUnitCost.value) purchaseUnitCost.value = rows[0].unit_cost;
    } catch { /* 이전 단가 조회 실패는 무시하고 직접 입력하게 둠 */ }
  }
}

function renderPurchaseSuggestions(keyword = '') {
  const suggested = getSuggestedProducts(keyword);
  activePurchaseSuggestionIndex = -1;
  purchaseProductSuggestions.replaceChildren();
  purchaseProductSearch.setAttribute('aria-expanded', 'true');

  if (!suggested.length) {
    const empty = document.createElement('p');
    empty.className = 'suggestion-empty';
    empty.textContent = '일치하는 상품이 없습니다. 상품명, 코드 또는 초성을 다시 입력하세요.';
    purchaseProductSuggestions.append(empty);
    purchaseProductSuggestions.hidden = false;
    return;
  }

  suggested.forEach((product, index) => {
    const option = document.createElement('button');
    option.type = 'button';
    option.className = 'product-suggestion';
    option.id = `purchase-product-option-${index}`;
    option.setAttribute('role', 'option');
    option.innerHTML = '<span><b></b><small></small></span><em></em>';
    option.querySelector('b').textContent = product.name;
    option.querySelector('small').textContent = product.code;
    option.querySelector('em').textContent = product.track_stock ? `재고 ${product.product_stock?.[0]?.quantity ?? '—'}개` : '첫 입고';
    option.addEventListener('mousedown', (event) => event.preventDefault());
    option.addEventListener('click', () => selectPurchaseProduct(product));
    purchaseProductSuggestions.append(option);
  });
  purchaseProductSuggestions.hidden = false;
  purchaseProductHint.textContent = keyword.trim() ? `${suggested.length}개 상품을 찾았습니다. ↑↓와 Enter로도 선택할 수 있습니다.` : '최근 입고한 상품과 추천 상품입니다. 상품명·코드·초성으로 찾을 수 있습니다.';
}

function movePurchaseSuggestion(step) {
  const options = [...purchaseProductSuggestions.querySelectorAll('.product-suggestion')];
  if (!options.length) return;
  activePurchaseSuggestionIndex = activePurchaseSuggestionIndex < 0 ? (step > 0 ? 0 : options.length - 1) : (activePurchaseSuggestionIndex + step + options.length) % options.length;
  options.forEach((option, index) => option.classList.toggle('active', index === activePurchaseSuggestionIndex));
  const activeOption = options[activePurchaseSuggestionIndex];
  purchaseProductSearch.setAttribute('aria-activedescendant', activeOption.id);
  activeOption.scrollIntoView({ block: 'nearest' });
}

function findPurchaseProduct() {
  return products.find((product) => product.code === purchaseProductValue.value) || null;
}

function renderPurchase() {
  const rows = document.querySelector('#purchaseRows');
  const total = purchaseItems.reduce((sum, item) => sum + item.quantity * item.unitCost, 0);
  rows.replaceChildren(...purchaseItems.map((item, index) => {
    const row = document.createElement('tr');
    [item.name, countText(item.quantity), `${item.unitCost.toLocaleString('ko-KR')}원`, `${Math.round(item.quantity * item.unitCost).toLocaleString('ko-KR')}원`].forEach((value) => {
      const cell = document.createElement('td'); cell.textContent = value; row.append(cell);
    });
    const removeCell = document.createElement('td');
    const removeButton = document.createElement('button');
    removeButton.type = 'button'; removeButton.textContent = '삭제';
    removeButton.addEventListener('click', () => { purchaseItems.splice(index, 1); renderPurchase(); });
    removeCell.append(removeButton); row.append(removeCell); return row;
  }));
  document.querySelector('#purchaseTableWrap').hidden = purchaseItems.length === 0;
  document.querySelector('#purchaseFooter').hidden = purchaseItems.length === 0;
  document.querySelector('#purchaseTotal').textContent = `합계 ${Math.round(total).toLocaleString('ko-KR')}원`;
}

const LAST_SUPPLIER_KEY = 'purchase-last-supplier';

function fillSupplierOptions() {
  purchaseSupplier.replaceChildren(new Option('거래처를 선택하세요', ''), ...suppliers.map((supplier) => new Option(supplier.name, supplier.id)));
  let remembered = '';
  try { remembered = localStorage.getItem(LAST_SUPPLIER_KEY) || ''; } catch { /* 저장 불가 시 무시 */ }
  if (suppliers.length === 1) purchaseSupplier.value = String(suppliers[0].id);
  else if (remembered && suppliers.some((s) => String(s.id) === remembered)) purchaseSupplier.value = remembered;
}

function preparePurchases() {
  fillSupplierOptions();
  [purchaseSupplier, purchaseDate, purchaseProductSearch, purchaseQuantity, purchaseUnitCost, purchaseLotNo, purchaseExpiryDate, document.querySelector('#addPurchaseItem'), document.querySelector('#newSupplierToggle'), document.querySelector('#purchaseExtraToggle')].forEach((element) => { element.disabled = false; });
  purchaseDate.value = getLocalDate();
  purchaseDate.max = getLocalDate();
  purchaseExpiryDate.min = getLocalDate();
  purchaseProductHint.textContent = '상품명·코드·초성을 입력하거나 입력창을 눌러 추천 상품을 확인하세요.';
  document.querySelector('#purchaseMessage').textContent = '상품을 검색해 수량·단가를 넣고 "입고 목록에 담기"를 누르세요. 다 담았으면 아래에서 입고 등록을 누르면 끝입니다.';
}

async function loadSuppliers() {
  const response = await api('suppliers?select=id,name&order=name');
  if (!response.ok) throw new Error('거래처 정보를 불러오지 못했습니다.');
  suppliers = await response.json();
}

// 읽은 댓글 시점은 이 브라우저에만 저장 (로그인한 사용자별)
function readMarks() {
  try { return JSON.parse(localStorage.getItem(`task-comment-read-${currentUser?.id}`) || '{}'); } catch { return {}; }
}
function markTaskRead(taskId) {
  const list = taskComments.get(taskId) || [];
  if (!list.length) return;
  const marks = readMarks();
  marks[taskId] = list[list.length - 1].created_at;
  try { localStorage.setItem(`task-comment-read-${currentUser?.id}`, JSON.stringify(marks)); } catch { /* 저장 불가 시 무시 */ }
}
// 댓글이 있으면 작은 말풍선을 만들어 돌려줌. 내가 읽지 않은 남의 댓글이 있으면 '안 읽음' 색
function makeCommentBubble(taskId) {
  const list = taskComments.get(taskId) || [];
  if (!list.length) return null;
  const seenAt = readMarks()[taskId] || '';
  const unread = list.filter((comment) => comment.author_id !== currentUser?.id && comment.created_at > seenAt).length;
  const bubble = document.createElement('i');
  bubble.className = `comment-bubble ${unread ? 'unread' : 'read'}`;
  bubble.textContent = unread ? String(unread) : String(list.length);
  bubble.title = unread ? `읽지 않은 댓글 ${unread}개` : `댓글 ${list.length}개 (읽음)`;
  bubble.setAttribute('aria-label', bubble.title);
  return bubble;
}

async function loadTasks() {
  const taskColumns = 'id,title,description,status,priority,due_date,scheduled_time,created_by,created_at,task_assignees(user_id)';
  // 반려동물 연결 정보(pet_id)까지 읽는다. 아직 그 열이 없는 환경이면 기존 열만으로 한 번 더 읽어 업무 화면이 깨지지 않게 한다.
  let response = await api(`action_tasks?select=${taskColumns},pet_id,pet:pets(id,name,owner:owners(name))&order=due_date.asc`);
  if (!response.ok) response = await api(`action_tasks?select=${taskColumns}&order=due_date.asc`);
  if (!response.ok) return;
  tasks = await response.json();
  try {
    const commentRows = await apiAll('task_comments?select=task_id,author_id,created_at&order=created_at.asc,id.asc');
    taskComments = commentRows.reduce((result, row) => result.set(row.task_id, [...(result.get(row.task_id) || []), row]), new Map());
  } catch { taskComments = new Map(); }
  if (currentProfile?.role === 'admin') {
    const profilesResponse = await api('profiles?select=id,display_name,role&active=eq.true&order=display_name');
    if (profilesResponse.ok) {
      teamMembers = await profilesResponse.json();
      const select = document.querySelector('#newTaskAssignee');
      select.replaceChildren(new Option('담당자 선택', ''), ...teamMembers.map((member) => new Option(`${member.display_name} (${member.role === 'admin' ? '대표' : '직원'})`, member.id)));
    }
  }
  renderCalendar();
}

function taskChoiceLabel(task) {
  const status = { todo: '할 일', doing: '진행 중', done: '완료', hold: '보류' }[task.status] || '';
  return `${task.scheduled_time ? task.scheduled_time.slice(0, 5) + ' · ' : ''}${task.title} · ${status}`;
}

function renderCalendar() {
  const grid = document.querySelector('#taskCalendar');
  let dayList = document.querySelector('#taskDayList');
  if (!dayList) {
    dayList = document.createElement('section');
    dayList.id = 'taskDayList';
    dayList.className = 'task-day-list';
    dayList.hidden = true;
    document.querySelector('#taskDetailTitle').before(dayList);
  }
  dayList.querySelectorAll('button').forEach((button) => {
    const task = tasks.find((item) => String(item.id) === button.dataset.taskId);
    if (task) button.textContent = taskChoiceLabel(task);
  });
  const year = calendarDate.getFullYear(); const month = calendarDate.getMonth();
  document.querySelector('#calendarTitle').textContent = `${year}.${String(month + 1).padStart(2, '0')}`;
  grid.replaceChildren();
  const first = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();
  for (let index = 0; index < first + days; index += 1) {
    const day = document.createElement('button'); day.type = 'button'; day.className = 'task-day';
    if (index < first) { day.classList.add('muted'); day.disabled = true; day.setAttribute('aria-hidden', 'true'); grid.append(day); continue; }
    const date = `${year}-${String(month + 1).padStart(2, '0')}-${String(index - first + 1).padStart(2, '0')}`;
    const dayTasks = tasks.filter((task) => task.due_date === date);
    day.setAttribute('aria-label', `${date} · 업무 ${dayTasks.length}건`);
    day.title = dayTasks.map((task) => task.title).join('\n');
    day.innerHTML = `<time>${index - first + 1}</time>`;
    dayTasks.slice(0, 2).forEach((task) => { const chip = document.createElement('span'); chip.className = `task-chip ${task.status}`; const bubble = makeCommentBubble(task.id); if (bubble) chip.append(bubble); chip.append(task.scheduled_time ? `${task.scheduled_time.slice(0, 5)} ${task.title}` : task.title); day.append(chip); });
    if (dayTasks.length > 2) {
      const more = document.createElement('span');
      more.className = 'task-more';
      more.textContent = `+${dayTasks.length - 2}건`;
      day.append(more);
    }
    day.addEventListener('click', () => {
      dayList.hidden = false;
      const heading = document.createElement('h3');
      heading.textContent = `${date} · 업무 ${dayTasks.length}건`;
      dayList.replaceChildren(heading);
      if (!dayTasks.length) {
        const empty = document.createElement('p');
        empty.textContent = '등록된 업무가 없습니다.';
        dayList.append(empty);
        if (selectedTask) taskCommentDrafts.set(selectedTask.id, document.querySelector('#commentBody').value);
        selectedTask = null; taskDetailVersion += 1;
        document.querySelector('#taskDetailTitle').textContent = '업무를 선택하세요';
        document.querySelector('#taskDetailMeta').textContent = `${date}에는 등록된 업무가 없습니다.`;
        document.querySelector('#taskStatusControls').hidden = true;
        showTaskPet(null);
        document.querySelector('#commentForm').hidden = true;
        document.querySelector('#commentList').replaceChildren();
        document.querySelector('#commentBody').value = '';
        setTaskActionMessage('');
      }
      dayTasks.forEach((task) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.taskId = task.id;
        button.textContent = taskChoiceLabel(task);
        button.addEventListener('click', () => showTask(task));
        dayList.append(button);
      });
      if (dayTasks[0]) showTask(dayTasks[0]);
      if (matchMedia('(max-width: 860px)').matches) dayList.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
    grid.append(day);
  }
}

let taskDetailVersion = 0;
const taskCommentDrafts = new Map();

function setTaskActionMessage(text) {
  let message = document.querySelector('#taskActionMessage');
  if (!message) {
    message = document.createElement('p'); message.id = 'taskActionMessage'; message.className = 'form-message';
    message.setAttribute('role', 'status');
    document.querySelector('#taskStatusControls').after(message);
  }
  message.textContent = text;
}

// 업무에 연결된 반려동물을 상세에 보인다. 알림 버튼은 관리자에게만, 반려동물이 연결된 업무에서만 보인다.
function showTaskPet(task) {
  const petLine = document.querySelector('#taskDetailPet');
  const notify = document.querySelector('#taskDetailNotify');
  if (task && task.pet) {
    petLine.textContent = `연결된 반려동물: ${task.pet.name}${task.pet.owner && task.pet.owner.name ? ` (${task.pet.owner.name})` : ''}`;
    petLine.hidden = false;
  } else {
    petLine.hidden = true;
  }
  notify.hidden = !(currentProfile?.role === 'admin' && task && task.pet);
}

async function showTask(task) {
  const requestVersion = ++taskDetailVersion;
  const input = document.querySelector('#commentBody');
  if (selectedTask && selectedTask.id !== task.id) {
    taskCommentDrafts.set(selectedTask.id, input.value);
    input.value = taskCommentDrafts.get(task.id) || '';
  }
  selectedTask = task;
  setTaskActionMessage('댓글을 불러오는 중…');
  document.querySelector('#commentList').replaceChildren();
  document.querySelectorAll('#taskDayList button').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.taskId === String(task.id))));
  document.querySelector('#taskDetailTitle').textContent = task.title;
  document.querySelector('#taskDetailMeta').textContent = `${task.due_date || '마감일 없음'} · ${task.priority === 'high' ? '높은 우선순위' : '일반 우선순위'}${task.description ? ` · ${task.description}` : ''}`;
  showTaskPet(task);
  const controls = document.querySelector('#taskStatusControls');
  const assigned = task.task_assignees?.some((item) => item.user_id === currentUser.id);
  controls.hidden = !(currentProfile?.role === 'admin' || assigned);
  document.querySelector('#taskStatus').value = task.status;
  document.querySelector('#commentForm').hidden = false;
  try {
    const [response, profilesResponse] = await Promise.all([
      api(`task_comments?select=id,author_id,body,created_at&task_id=eq.${task.id}&order=created_at.asc`),
      api('profiles?select=id,display_name'),
    ]);
    if (!response.ok) throw new Error('comments unavailable');
    const comments = await response.json();
    const names = profilesResponse.ok ? new Map((await profilesResponse.json()).map((profile) => [profile.id, profile.display_name])) : new Map();
    if (requestVersion !== taskDetailVersion) return;
    taskComments.set(task.id, comments.map((comment) => ({ task_id: task.id, author_id: comment.author_id, created_at: comment.created_at })));
    markTaskRead(task.id);
    renderCalendar();
    const list = document.querySelector('#commentList');
    list.replaceChildren(...comments.map((comment) => {
      const item = document.createElement('article'); item.className = 'comment';
      const name = document.createElement('b'); name.textContent = names.get(comment.author_id) || '사용자';
      const body = document.createElement('span'); body.textContent = comment.body;
      item.append(name, body); return item;
    }));
    setTaskActionMessage('');
  } catch {
    if (requestVersion === taskDetailVersion) setTaskActionMessage('댓글을 불러오지 못했습니다. 업무를 다시 선택해 확인하세요.');
  }
}

const SESSION_STORAGE_KEY = 'pharmacy-session';

// "로그인 유지"를 켜 두면(기본) 새로고침·브라우저 종료·컴퓨터 재부팅 뒤에도 로그인이 이어진다. 끄면 이 창을 닫을 때까지만 유지된다.
const KEEP_LOGIN_KEY = 'pharmacy-keep-login';
function keepLoginOn() {
  try { return localStorage.getItem(KEEP_LOGIN_KEY) !== '0'; } catch { return true; }
}
function saveSession(session) {
  const value = JSON.stringify({ refresh_token: session.refresh_token });
  try {
    if (keepLoginOn()) { localStorage.setItem(SESSION_STORAGE_KEY, value); sessionStorage.removeItem(SESSION_STORAGE_KEY); }
    else { sessionStorage.setItem(SESSION_STORAGE_KEY, value); localStorage.removeItem(SESSION_STORAGE_KEY); }
  } catch {}
}

function clearSession() {
  try { localStorage.removeItem(SESSION_STORAGE_KEY); } catch {}
  try { sessionStorage.removeItem(SESSION_STORAGE_KEY); } catch {}
}

async function signOut() {
  if (accessToken) await fetch(`${config.supabaseUrl}/auth/v1/logout`, { method: 'POST', headers: { apikey: config.supabasePublishableKey, Authorization: `Bearer ${accessToken}` } });
  clearSession();
  window.location.reload();
}

// 로그인(비밀번호) 또는 새로고침 후 세션 복원(refresh_token) 양쪽에서 공용으로 쓰는 로그인 완료 처리
async function completeLogin(session) {
  accessToken = session.access_token;
  currentUser = session.user;
  try {
    products = await apiAll('products?select=id,code,name,sale_price,track_stock,supplier_id,product_stock(quantity),product_costs(purchase_price,updated_at,list_price,supplier_name_raw),product_categories(name)&order=code');
  } catch {
    throw new Error('상품 정보를 불러오지 못했습니다.');
  }
  productSearch.disabled = false;
  productMessage.hidden = true;
  productTableWrap.hidden = false;
  renderProducts();
  prepareSales();
  preparePetSearch();
  loadPetVisitSuggestions();
  const profileResponse = await fetch(`${config.supabaseUrl}/rest/v1/profiles?select=role&id=eq.${session.user.id}`, { headers: { apikey: config.supabasePublishableKey, Authorization: `Bearer ${accessToken}` } });
  const profile = profileResponse.ok ? (await profileResponse.json())[0] : null;
  currentProfile = profile;
  syncSaleUnitCostButton();
  document.querySelector('#roleBadge').textContent = profile?.role === 'admin' ? '현재 상태: admin (관리자)' : profile?.role === 'staff' ? '현재 상태: staff (직원)' : '현재 상태: 권한 확인 필요';
  document.querySelector('#roleBadge').dataset.role = profile?.role || '';
  await loadTasks();
  await loadDashboard();
  loadReminderCandidates(); // 관리자만: 알림 후보(대시보드 달력·메시지 화면)
  prepareSalesHistory();
  if (profile?.role !== 'admin') {
    document.querySelector('[data-view="analytics"]').hidden = true;
  } else {
    document.querySelector('#ownerTaskForm').hidden = false;
    document.querySelector('#newTaskDueDate').value = getLocalDate();
    document.querySelector('#dashboardNewAppointment').hidden = false;
    document.querySelector('#purchaseNav').hidden = false;
    document.querySelector('#structureNav').hidden = false;
    document.querySelector('#legacySalesNav').hidden = false;
    document.querySelector('#messagingNav').hidden = false;
    document.querySelector('#adNav').hidden = false;
    window.AdView?.start(); // 광고 효율(관리자 전용)
    loadLegacySales();
    renderSiteStructure();
    document.querySelector('#purchaseQuickAction')?.removeAttribute('hidden');
    try {
      await Promise.all([loadSuppliers(), loadInventoryMovements()]);
      preparePurchases();
      prepareCostLookup();
      prepareInventoryLedger();
    } catch (error) {
      document.querySelector('#purchaseMessage').textContent = error.message;
      productMessage.textContent = error.message;
    }
    const weatherResponse = await api('environmental_data?select=date,temp_max,temp_min,temp_mean,precipitation_mm&order=date');
    analyticsWeather = weatherResponse.ok ? await weatherResponse.json() : [];
    await refreshAnalyticsData();
    loadSeoulForecast().then((forecast) => {
      analyticsForecast = forecast; analyticsForecastError = '';
      renderAnalytics(analyticsSales, analyticsSaleItems);
    }).catch(() => {
      analyticsForecast = []; analyticsForecastError = '예보를 불러오지 못했습니다.';
      renderAnalytics(analyticsSales, analyticsSaleItems);
    });
  }
  loginButton.textContent = '로그아웃';
  saveSession(session);
}

async function restoreSession() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(SESSION_STORAGE_KEY) || sessionStorage.getItem(SESSION_STORAGE_KEY) || 'null'); } catch { saved = null; }
  if (!saved?.refresh_token || !hasConfig()) return;
  try {
    const auth = await fetch(`${config.supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: { apikey: config.supabasePublishableKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: saved.refresh_token })
    });
    if (!auth.ok) { clearSession(); return; }
    const session = await auth.json();
    await completeLogin(session);
  } catch {
    clearSession();
  }
}

loginButton.addEventListener('click', () => {
  if (accessToken) {
    signOut().catch(() => { document.querySelector('#roleBadge').textContent = '로그아웃을 완료하지 못했습니다. 인터넷 연결을 확인하고 다시 눌러주세요.'; });
    return;
  }
  if (!hasConfig()) { document.querySelector('#loginMessage').textContent = '연결 설정을 확인할 수 없습니다. 관리자에게 문의해 주세요.'; loginDialog.showModal(); return; }
  document.querySelector('#keepLogin').checked = keepLoginOn();
  loginDialog.showModal();
});
document.querySelector('#closeLogin').addEventListener('click', () => loginDialog.close());
petSearchButton.addEventListener('click', () => searchPets(petSearchInput.value));
petSearchInput.addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); searchPets(petSearchInput.value); } });
petShowAllButton.addEventListener('click', togglePetAllList);
petMicButton.addEventListener('click', () => {
  if (!petRecognition) return;
  petMicButton.classList.add('listening');
  petSearchMessage.textContent = '듣는 중... 반려동물 이름을 말씀해 주세요.';
  try { petRecognition.start(); } catch { petMicButton.classList.remove('listening'); }
});
let newPetOrigin = 'pets'; // 'pets' | 'sales' — 등록 완료 후 어디로 이어줄지 구분

// ---- 등록 창: 이미 등록된 보호자·반려동물 보여 주기 ----
const PetReg = window.PetRegistrationCore;
const newOwnerNameInput = document.querySelector('#newOwnerName');
const newOwnerPhoneInput = document.querySelector('#newOwnerPhone');
const newPetNameInput = document.querySelector('#newPetName');
const newOwnerMatches = document.querySelector('#newOwnerMatches');
const newOwnerPicked = document.querySelector('#newOwnerPicked');
const newPetDupNotice = document.querySelector('#newPetDupNotice');
let ownerDirectory = null; // [{ id, name, phone, pets: [{ id, name, species }] }]
let ownerDirectoryRequest = null;
let pickedOwner = null; // 목록에서 고른 기존 보호자 { id, name }
let ownerChoiceAcknowledged = false; // 같은 이름의 보호자가 있어도 "다른 분"이라고 한 번 더 눌렀는지

function loadOwnerDirectory() {
  if (ownerDirectory) return Promise.resolve(ownerDirectory);
  if (!ownerDirectoryRequest) {
    ownerDirectoryRequest = apiAll('owners?select=id,name,phone,pets(id,name,species,last_visit_on)&order=name.asc')
      .then((rows) => { ownerDirectory = rows.map((owner) => ({ id: owner.id, name: owner.name, phone: owner.phone, pets: Array.isArray(owner.pets) ? owner.pets : [] })); return ownerDirectory; })
      .finally(() => { ownerDirectoryRequest = null; });
  }
  return ownerDirectoryRequest;
}

function openExistingPet(petId) {
  newPetDialog.close();
  if (newPetOrigin === 'sales') {
    const entry = [...salePetDirectory].find(([, id]) => id === petId);
    if (entry) { applySalePet(entry[0]); document.querySelector('#saleMessage').textContent = `${entry[0]}을(를) 골랐습니다.`; saleProductSearch.focus(); }
  } else {
    showPetDetail(petId);
  }
}

function renderRegistrationHints() {
  newOwnerMatches.replaceChildren(); newOwnerMatches.hidden = true;
  newPetDupNotice.replaceChildren(); newPetDupNotice.hidden = true;
  const submit = newPetForm.querySelector('button[type=submit]');
  submit.disabled = false;
  newOwnerPhoneInput.closest('div').hidden = Boolean(pickedOwner);
  if (!ownerDirectory) return;
  const ownerName = newOwnerNameInput.value;
  if (!pickedOwner) {
    const matches = PetReg.findOwners(ownerDirectory, ownerName, newOwnerPhoneInput.value);
    if (matches.length) {
      const title = document.createElement('p');
      title.className = 'pet-owner-matches-title';
      title.textContent = matches.some((owner) => owner.exactName) ? '같은 이름의 보호자가 이미 등록되어 있습니다. 같은 분이면 눌러서 고르세요.' : '비슷한 이름의 보호자가 있습니다. 같은 분이면 눌러서 고르세요.';
      newOwnerMatches.append(title);
      matches.forEach((owner) => {
        const card = document.createElement('button');
        card.type = 'button'; card.className = 'pet-owner-card';
        const name = document.createElement('b'); name.textContent = owner.name;
        const info = document.createElement('span'); info.textContent = PetReg.ownerSummary(owner);
        const action = document.createElement('em'); action.textContent = owner.samePhone ? '전화번호가 같습니다 · 이 보호자에게 추가' : '이 보호자에게 추가';
        card.append(name, info, action);
        card.addEventListener('click', () => pickOwner(owner));
        newOwnerMatches.append(card);
      });
      newOwnerMatches.hidden = false;
    }
  }
  const dup = PetReg.duplicateCheck(ownerDirectory, { petName: newPetNameInput.value, pickedOwnerId: pickedOwner ? pickedOwner.id : null, ownerName });
  if (dup.message) {
    const text = document.createElement('p');
    text.className = dup.blocked ? 'pet-dup-title is-blocked' : 'pet-dup-title';
    text.textContent = dup.message;
    newPetDupNotice.append(text);
    dup.samePets.slice(0, 4).forEach(({ pet, owner }) => {
      const row = document.createElement('div'); row.className = 'pet-dup-row';
      const label = document.createElement('span');
      label.textContent = `${pet.name} · 보호자 ${owner.name}${owner.phone ? ` · ${PetReg.formatPhone(owner.phone)}` : ''}${pet.last_visit_on ? ` · 마지막 방문 ${pet.last_visit_on}` : ''}`;
      const open = document.createElement('button'); open.type = 'button'; open.className = 'pet-dup-open';
      open.textContent = newPetOrigin === 'sales' ? '이 아이로 선택' : '이 아이 보기';
      open.addEventListener('click', () => openExistingPet(pet.id));
      row.append(label, open);
      newPetDupNotice.append(row);
    });
    newPetDupNotice.hidden = false;
  }
  if (dup.blocked) submit.disabled = true;
}

function renderPickedOwner() {
  newOwnerPicked.replaceChildren();
  newOwnerPicked.hidden = !pickedOwner;
  newOwnerNameInput.readOnly = Boolean(pickedOwner);
  if (!pickedOwner) return;
  const owner = ownerDirectory ? ownerDirectory.find((item) => item.id === pickedOwner.id) : null;
  const text = document.createElement('span');
  text.textContent = `✓ ${pickedOwner.name} 보호자에게 새 반려동물을 추가합니다${owner ? ` (${PetReg.ownerSummary(owner)})` : ''}`;
  const change = document.createElement('button'); change.type = 'button'; change.className = 'pet-owner-change'; change.textContent = '다른 보호자로 바꾸기';
  change.addEventListener('click', () => { pickedOwner = null; ownerChoiceAcknowledged = false; renderPickedOwner(); renderRegistrationHints(); newOwnerNameInput.focus(); });
  newOwnerPicked.append(text, change);
}

function pickOwner(owner) {
  pickedOwner = { id: owner.id, name: owner.name };
  ownerChoiceAcknowledged = false;
  newOwnerNameInput.value = owner.name;
  newOwnerPhoneInput.value = '';
  renderPickedOwner();
  renderRegistrationHints();
  newPetNameInput.focus();
}

function resetRegistrationState() {
  pickedOwner = null;
  ownerChoiceAcknowledged = false;
  renderPickedOwner();
  renderRegistrationHints();
}

function openNewPetDialog(origin) {
  newPetOrigin = origin;
  newPetFormMessage.textContent = '';
  resetRegistrationState();
  newPetDialog.showModal();
  newOwnerNameInput.focus();
  loadOwnerDirectory().then(renderRegistrationHints).catch(() => { /* 목록을 못 불러와도 등록은 계속 할 수 있다 */ });
}
[newOwnerNameInput, newOwnerPhoneInput, newPetNameInput].forEach((input) => input.addEventListener('input', () => { ownerChoiceAcknowledged = false; renderRegistrationHints(); }));
newPetDialog.addEventListener('close', resetRegistrationState);
newPetToggle.addEventListener('click', () => openNewPetDialog('pets'));
salePetNewButton.addEventListener('click', () => openNewPetDialog('sales'));
salePetSearch.addEventListener('focus', () => renderSalePetSuggestions(salePetSearch.value));
salePetSearch.addEventListener('input', () => { renderSalePetSuggestions(salePetSearch.value); syncSalePetTarget(); });
salePetSearch.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowDown') { event.preventDefault(); if (salePetSuggestions.hidden) renderSalePetSuggestions(salePetSearch.value); moveSalePetSuggestion(1); }
  if (event.key === 'ArrowUp') { event.preventDefault(); if (salePetSuggestions.hidden) renderSalePetSuggestions(salePetSearch.value); moveSalePetSuggestion(-1); }
  if (event.key === 'Escape') { event.preventDefault(); closeSalePetSuggestions(); }
  if (event.key === 'Enter') {
    event.preventDefault();
    if (salePetSuggestions.hidden) return;
    const options = [...salePetSuggestions.querySelectorAll('.product-suggestion')];
    const selectedOption = options[activeSalePetSuggestionIndex] || options[0];
    selectedOption?.click();
  }
});
document.addEventListener('click', (event) => {
  if (!event.target.closest('.sale-pet-field')) closeSalePetSuggestions();
});
document.querySelector('#closeNewPetDialog').addEventListener('click', () => newPetDialog.close());
newPetForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const ownerName = document.querySelector('#newOwnerName').value.trim();
  const petName = document.querySelector('#newPetName').value.trim();
  if (!ownerName) { document.querySelector('#newOwnerName').focus(); return; }
  if (!petName) { document.querySelector('#newPetName').focus(); return; }
  // 이미 있는 반려동물이면 새로 만들지 않는다(목록이 안 불러와졌을 때는 서버가 같은 보호자의 같은 이름을 막는다).
  const registrationCheck = ownerDirectory ? PetReg.duplicateCheck(ownerDirectory, { petName, pickedOwnerId: pickedOwner ? pickedOwner.id : null, ownerName }) : { blocked: false };
  if (registrationCheck.blocked) { newPetFormMessage.textContent = registrationCheck.message; return; }
  // 같은 이름의 보호자가 이미 있는데 목록에서 고르지 않았다면 한 번 더 확인한다. 전화번호가 같은 보호자가 있으면 그 보호자로 붙인다.
  let targetOwnerId = pickedOwner ? pickedOwner.id : null;
  if (!targetOwnerId && ownerDirectory) {
    const sameNameOwners = PetReg.findOwners(ownerDirectory, ownerName, newOwnerPhoneInput.value).filter((owner) => owner.exactName);
    const samePhoneOwner = sameNameOwners.find((owner) => owner.samePhone);
    if (samePhoneOwner) {
      targetOwnerId = samePhoneOwner.id;
      const again = PetReg.duplicateCheck(ownerDirectory, { petName, pickedOwnerId: targetOwnerId, ownerName });
      if (again.blocked) { newPetFormMessage.textContent = again.message; return; }
    } else if (sameNameOwners.length && !ownerChoiceAcknowledged) {
      ownerChoiceAcknowledged = true;
      newPetFormMessage.textContent = `같은 이름의 보호자가 이미 ${sameNameOwners.length}명 있습니다. 같은 분이면 위 목록에서 눌러 고르세요. 다른 분이 맞으면 등록 버튼을 한 번 더 누르세요.`;
      return;
    }
  }
  newPetFormMessage.textContent = '등록 중...';
  const neuteredValue = document.querySelector('#newPetNeutered').value;
  const weightValue = document.querySelector('#newPetWeight').value;
  const petFields = {
    p_species: document.querySelector('#newPetSpecies').value,
    p_breed: document.querySelector('#newPetBreed').value.trim() || null,
    p_sex: document.querySelector('#newPetSex').value,
    p_neutered: neuteredValue === '' ? null : neuteredValue === 'true',
    p_birth_date: document.querySelector('#newPetBirth').value || null,
    p_coat_color: document.querySelector('#newPetCoat').value.trim() || null,
    p_weight_kg: weightValue === '' ? null : Number(weightValue)
  };
  try {
    const response = targetOwnerId
      ? await api('rpc/rpc_create_pet_for_owner', { method: 'POST', body: JSON.stringify({ p_owner_id: targetOwnerId, p_pet_name: petName, ...petFields }) })
      : await api('rpc/rpc_create_pet', { method: 'POST', body: JSON.stringify({ p_owner_name: ownerName, p_owner_phone: newOwnerPhoneInput.value.trim() || null, p_pet_name: petName, ...petFields }) });
    if (!response.ok) {
      const errorBody = await response.json().catch(() => ({}));
      const reason = String(errorBody.message || '');
      if (/duplicate pet/i.test(reason)) throw new Error(`"${petName}" 이름은 이미 등록되어 있습니다.`);
      if (/owner not found/i.test(reason)) throw new Error('보호자 정보를 찾지 못했습니다. 창을 닫고 다시 시도해 주세요.');
      throw new Error(reason || '등록에 실패했습니다.');
    }
    const newPetId = await response.json();
    ownerDirectory = null; allPetsCache = null; // 새로 생긴 보호자·반려동물이 다음 목록에 보이도록
    const label = `${petName} (${ownerName})`;
    newPetForm.reset();
    newPetDialog.close();
    if (newPetOrigin === 'sales') {
      salePetDirectory.set(label, newPetId);
      applySalePet(label);
      document.querySelector('#saleMessage').textContent = `${label} 등록 완료 — 이 반려동물로 판매를 담을 수 있습니다.`;
      saleProductSearch.focus();
    } else {
      petCandidatesWrap.hidden = true;
      await showPetDetail(newPetId);
    }
  } catch (error) {
    newPetFormMessage.textContent = error.message;
  }
});
productSearch.addEventListener('input', () => renderProducts(productSearch.value));
ledgerMonth.addEventListener('change', (event) => {
  selectedLedgerMonth = event.target.value;
  renderProducts(productSearch.value);
});
purchaseProductSearch.addEventListener('focus', () => renderPurchaseSuggestions(purchaseProductSearch.value));
purchaseProductSearch.addEventListener('input', () => {
  purchaseProductValue.value = '';
  renderPurchaseSuggestions(purchaseProductSearch.value);
});
purchaseProductSearch.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowDown') { event.preventDefault(); if (purchaseProductSuggestions.hidden) renderPurchaseSuggestions(purchaseProductSearch.value); movePurchaseSuggestion(1); }
  if (event.key === 'ArrowUp') { event.preventDefault(); if (purchaseProductSuggestions.hidden) renderPurchaseSuggestions(purchaseProductSearch.value); movePurchaseSuggestion(-1); }
  if (event.key === 'Escape') { event.preventDefault(); closePurchaseSuggestions(); }
  if (event.key === 'Enter') {
    event.preventDefault();
    if (purchaseProductSuggestions.hidden) return;
    const options = [...purchaseProductSuggestions.querySelectorAll('.product-suggestion')];
    const selectedOption = options[activePurchaseSuggestionIndex] || options[0];
    selectedOption?.click();
  }
});
document.addEventListener('click', (event) => {
  if (!event.target.closest('.purchase-product-field')) closePurchaseSuggestions();
});

document.querySelector('#newSupplierToggle').addEventListener('click', () => {
  const row = document.querySelector('#newSupplierRow');
  row.hidden = !row.hidden;
  if (!row.hidden) document.querySelector('#newSupplierName').focus();
});

document.querySelector('#saveSupplier').addEventListener('click', async () => {
  const nameInput = document.querySelector('#newSupplierName');
  const name = nameInput.value.trim();
  const message = document.querySelector('#purchaseMessage');
  if (!name) { nameInput.focus(); return; }
  try {
    const existingIds = await apiAll('suppliers?select=id&order=id.desc&limit=1');
    const nextId = (existingIds[0]?.id || 0) + 1;
    const response = await api('suppliers', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ id: nextId, name }) });
    if (!response.ok) throw new Error('거래처 등록에 실패했습니다.');
    const [created] = await response.json();
    suppliers.push(created);
    suppliers.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
    fillSupplierOptions();
    purchaseSupplier.value = String(created.id);
    nameInput.value = '';
    document.querySelector('#newSupplierRow').hidden = true;
    message.textContent = `거래처 "${created.name}"를 추가하고 선택했습니다.`;
  } catch (error) { message.textContent = error.message; }
});

document.querySelector('#purchaseExtraToggle').addEventListener('click', (event) => {
  document.querySelector('#purchaseExtraFields').hidden = false;
  event.target.hidden = true;
});
saleProductSearch.addEventListener('focus', () => renderProductSuggestions(saleProductSearch.value));
saleProductSearch.addEventListener('click', () => {
  if (saleProductSuggestions.hidden) renderProductSuggestions(saleProductSearch.value);
});
saleProductSearch.addEventListener('input', () => {
  saleProductValue.value = '';
  setSaleUnitCost(null);
  renderProductSuggestions(saleProductSearch.value);
});
saleProductMicButton.addEventListener('click', () => {
  if (!saleProductRecognition) return;
  saleProductMicButton.classList.add('listening');
  saleProductHint.textContent = '듣는 중... 상품 이름을 말씀해 주세요.';
  try { saleProductRecognition.start(); } catch { saleProductMicButton.classList.remove('listening'); }
});
saleProductSearch.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowDown') { event.preventDefault(); if (saleProductSuggestions.hidden) renderProductSuggestions(saleProductSearch.value); moveSuggestion(1); }
  if (event.key === 'ArrowUp') { event.preventDefault(); if (saleProductSuggestions.hidden) renderProductSuggestions(saleProductSearch.value); moveSuggestion(-1); }
  if (event.key === 'Escape') { event.preventDefault(); closeProductSuggestions(); }
  if (event.key === 'Enter') {
    event.preventDefault();
    if (saleProductSuggestions.hidden) return;
    const options = [...saleProductSuggestions.querySelectorAll('.product-suggestion')];
    const selectedOption = options[activeSuggestionIndex] || options[0];
    selectedOption?.click();
  }
});
document.addEventListener('click', (event) => {
  if (event.target.closest('.sale-product-picker')) return;
  if (event.target.closest('#addSaleItem') && !saleProductValue.value && saleProductSearch.value.trim()) return;
  closeProductSuggestions();
});
document.querySelector('#previousMonth').addEventListener('click', () => { calendarDate.setMonth(calendarDate.getMonth() - 1); renderCalendar(); });
document.querySelector('#nextMonth').addEventListener('click', () => { calendarDate.setMonth(calendarDate.getMonth() + 1); renderCalendar(); });
document.querySelector('#saveTaskStatus').addEventListener('click', async (event) => {
  if (!selectedTask || event.target.disabled) return;
  const task = selectedTask;
  const status = document.querySelector('#taskStatus').value;
  const release = lockSubmission('#taskStatusControls', event.target, '저장 중…');
  setTaskActionMessage('업무 상태를 저장하고 있습니다.');
  let saved = false;
  try {
    const response = await api(`action_tasks?id=eq.${task.id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    if (!response.ok) throw new Error('status not saved');
    saved = true; task.status = status;
    await loadTasks(); renderTodaySchedule();
    if (selectedTask?.id === task.id) {
      selectedTask.status = status;
      setTaskActionMessage('업무 상태를 저장했습니다.');
    }
  } catch {
    if (selectedTask?.id === task.id) {
      document.querySelector('#taskStatus').value = task.status;
      setTaskActionMessage(saved ? '업무 상태를 저장했습니다. 화면은 새로고침 후 확인해 주세요.' : '상태를 저장하지 못했습니다. 연결 상태와 변경 권한을 확인한 뒤 다시 저장하세요.');
    }
  } finally { release(); }
});
document.querySelector('#commentForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = event.target.querySelector('button[type="submit"]');
  if (!selectedTask || button.disabled) return;
  const task = selectedTask;
  const input = document.querySelector('#commentBody');
  const body = input.value.trim();
  if (!body) { input.focus(); return; }
  button.disabled = true;
  setTaskActionMessage('댓글을 저장하고 있습니다.');
  try {
    const response = await api('task_comments', { method: 'POST', body: JSON.stringify({ task_id: task.id, body }) });
    if (!response.ok) throw new Error('comment not saved');
    if (taskCommentDrafts.get(task.id)?.trim() === body) taskCommentDrafts.delete(task.id);
    if (selectedTask?.id === task.id) {
      if (input.value.trim() === body) input.value = '';
      await showTask(selectedTask);
      if (selectedTask?.id === task.id) setTaskActionMessage('댓글을 등록했습니다.');
    }
  } catch {
    if (selectedTask?.id === task.id) setTaskActionMessage('댓글 저장 결과를 확인하지 못했습니다. 입력한 내용은 보관했습니다. 업무를 다시 선택해 등록 여부를 확인하세요.');
  } finally { button.disabled = false; }
});
// ---- 업무 등록 폼: 반려동물 고르기(판매 관리와 같은 초성 검색 + 카드 클릭) ----
const newTaskPetSearch = document.querySelector('#newTaskPetSearch');
const newTaskPetSuggestions = document.querySelector('#newTaskPetSuggestions');
const newTaskPetId = document.querySelector('#newTaskPetId');
let newTaskPetLabel = '';
let newTaskPetPrefill = ''; // 제목에 미리 채워 둔 "이름 (보호자) " — 직접 고치지 않은 부분만 반려동물에 따라 바꾼다
let newTaskPetActive = -1;

function setTaskTitlePrefill(label) {
  const title = document.querySelector('#newTaskTitle');
  const next = label ? `${MessagingCore.plainPetLabel(label)} ` : '';
  if (!title.value.trim()) title.value = next;
  else if (newTaskPetPrefill && title.value.startsWith(newTaskPetPrefill)) title.value = next + title.value.slice(newTaskPetPrefill.length);
  newTaskPetPrefill = next && title.value.startsWith(next) ? next : '';
}

function closeTaskPetSuggestions() {
  newTaskPetActive = -1;
  newTaskPetSuggestions.hidden = true;
  newTaskPetSearch.setAttribute('aria-expanded', 'false');
  newTaskPetSearch.removeAttribute('aria-activedescendant');
}
function selectTaskPet(label) {
  const petId = salePetDirectory.get(label);
  if (!petId) return;
  newTaskPetSearch.value = label;
  newTaskPetLabel = label;
  newTaskPetId.value = String(petId);
  closeTaskPetSuggestions();
  setTaskTitlePrefill(label); // 이름을 다시 치지 않도록 제목을 미리 채운다
}
function renderTaskPetSuggestions(keyword = '') {
  if (!salePetDirectory.size) loadSalePetOptions().then(() => { if (document.activeElement === newTaskPetSearch) renderTaskPetSuggestions(newTaskPetSearch.value); });
  const labels = [...salePetDirectory.keys()].sort((a, b) => a.localeCompare(b, 'ko'));
  const matched = (keyword.trim() ? labels.filter((label) => matchesKoreanText(label, keyword)) : labels).slice(0, 8);
  newTaskPetActive = -1;
  newTaskPetSuggestions.replaceChildren();
  newTaskPetSearch.setAttribute('aria-expanded', 'true');
  if (!matched.length) {
    const empty = document.createElement('p');
    empty.className = 'suggestion-empty';
    empty.textContent = '일치하는 반려동물이 없습니다. 이름이나 초성을 다시 입력해 주세요.';
    newTaskPetSuggestions.append(empty);
  }
  matched.forEach((label, index) => {
    const option = document.createElement('button');
    option.type = 'button';
    option.className = 'product-suggestion';
    option.id = `task-pet-option-${index}`;
    option.setAttribute('role', 'option');
    option.textContent = label;
    option.addEventListener('mousedown', (event) => event.preventDefault());
    option.addEventListener('click', () => selectTaskPet(label));
    newTaskPetSuggestions.append(option);
  });
  newTaskPetSuggestions.hidden = false;
}
function moveTaskPetSuggestion(step) {
  const options = [...newTaskPetSuggestions.querySelectorAll('.product-suggestion')];
  if (!options.length) return;
  newTaskPetActive = newTaskPetActive < 0 ? (step > 0 ? 0 : options.length - 1) : (newTaskPetActive + step + options.length) % options.length;
  options.forEach((option, index) => option.classList.toggle('active', index === newTaskPetActive));
  newTaskPetSearch.setAttribute('aria-activedescendant', options[newTaskPetActive].id);
  options[newTaskPetActive].scrollIntoView({ block: 'nearest' });
}
newTaskPetSearch.addEventListener('focus', () => renderTaskPetSuggestions(newTaskPetSearch.value));
newTaskPetSearch.addEventListener('input', () => {
  if (newTaskPetSearch.value !== newTaskPetLabel) { // 고른 뒤 글자를 고치면 이전 반려동물 번호와 미리 채운 제목의 이름은 버린다
    if (newTaskPetLabel) setTaskTitlePrefill('');
    newTaskPetLabel = '';
    newTaskPetId.value = '';
  }
  renderTaskPetSuggestions(newTaskPetSearch.value);
});
newTaskPetSearch.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowDown') { event.preventDefault(); if (newTaskPetSuggestions.hidden) renderTaskPetSuggestions(newTaskPetSearch.value); moveTaskPetSuggestion(1); }
  if (event.key === 'ArrowUp') { event.preventDefault(); if (newTaskPetSuggestions.hidden) renderTaskPetSuggestions(newTaskPetSearch.value); moveTaskPetSuggestion(-1); }
  if (event.key === 'Enter' && newTaskPetActive >= 0) { event.preventDefault(); newTaskPetSuggestions.querySelectorAll('.product-suggestion')[newTaskPetActive]?.click(); }
  if (event.key === 'Escape') closeTaskPetSuggestions();
});
newTaskPetSearch.addEventListener('blur', () => setTimeout(closeTaskPetSuggestions, 120));

// 업무 상세의 [알림 보내기]: 그 업무의 반려동물·날짜·시간으로 채운 메시지 화면(예약 확인)을 연다.
document.querySelector('#taskDetailNotify').addEventListener('click', () => {
  const params = MessagingCore.reservationFromTask(selectedTask);
  if (params) msgOpenWith(params);
});

let pendingTaskAssignment = null;
document.querySelector('#newTaskForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.target;
  const button = form.querySelector('button[type="submit"]');
  if (button.disabled) return;
  const title = document.querySelector('#newTaskTitle').value.trim();
  const assignee = document.querySelector('#newTaskAssignee').value;
  if (!title || !assignee) return;
  let message = document.querySelector('#newTaskMessage');
  if (!message) { message = document.createElement('p'); message.id = 'newTaskMessage'; message.className = 'form-message'; message.setAttribute('role', 'status'); form.after(message); }
  if (newTaskPetSearch.value.trim() && !newTaskPetId.value) {
    message.textContent = '반려동물은 추천 목록에서 눌러 선택해 주세요. 연결하지 않으려면 칸을 비워 주세요.';
    newTaskPetSearch.focus();
    return;
  }
  const release = lockSubmission('#newTaskForm', button, '업무 저장 중…');
  let creationUnknown = false;
  let completed = false;
  try {
    if (!pendingTaskAssignment) {
      let response;
      try {
        response = await api('action_tasks', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ title, due_date: document.querySelector('#newTaskDueDate').value || null, scheduled_time: document.querySelector('#newTaskTime').value || null, priority: document.querySelector('#newTaskPriority').value, pet_id: newTaskPetId.value ? Number(newTaskPetId.value) : null }) });
      } catch { creationUnknown = true; throw new Error('creation result unknown'); }
      if (!response.ok) throw new Error('task not saved');
      creationUnknown = true;
      const [task] = await response.json();
      pendingTaskAssignment = { id: task.id, title };
      creationUnknown = false;
    }
    const assigned = await api('task_assignees', { method: 'POST', body: JSON.stringify({ task_id: pendingTaskAssignment.id, user_id: assignee }) });
    // A retry can find the exact assignment already saved after an interrupted response.
    if (!assigned.ok) {
      if (assigned.status !== 409) throw new Error('assignment not saved');
      const verified = await api(`task_assignees?select=task_id&task_id=eq.${pendingTaskAssignment.id}&user_id=eq.${assignee}`);
      if (!verified.ok || !(await verified.json()).length) throw new Error('assignment not confirmed');
    }
    pendingTaskAssignment = null; completed = true;
    form.reset(); newTaskPetLabel = ''; newTaskPetPrefill = ''; newTaskPetId.value = ''; // 숨은 입력칸은 reset으로 비워지지 않아 직접 비운다
    document.querySelector('#newTaskDueDate').value = getLocalDate();
    message.textContent = '업무를 등록했습니다.';
    try { await loadTasks(); await loadDashboard(); }
    catch { message.textContent = '업무를 등록했습니다. 화면은 새로고침 후 확인해 주세요.'; }
  } catch {
    message.textContent = pendingTaskAssignment
      ? `“${pendingTaskAssignment.title}” 업무는 저장됐지만 담당자 연결을 확인하지 못했습니다. 담당자를 확인하고 연결을 다시 시도하세요. 같은 업무를 새로 만들지 않습니다.`
      : creationUnknown ? '업무 저장 결과를 확인하지 못했습니다. 다시 등록하기 전에 새로고침해 달력을 확인하세요.' : '업무를 저장하지 못했습니다. 입력 내용과 연결 상태를 확인해 주세요.';
  } finally {
    release();
    form.querySelectorAll('input,#newTaskPriority').forEach((control) => { control.disabled = Boolean(pendingTaskAssignment); });
    if (pendingTaskAssignment) button.textContent = '담당자 연결 다시 시도';
    else if (completed) button.textContent = '업무 등록';
    if (creationUnknown) { button.disabled = true; button.textContent = '새로고침 후 결과 확인'; }
  }
});

document.querySelector('#loginForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const message = document.querySelector('#loginMessage');
  message.textContent = '';
  try {
    const email = document.querySelector('#email').value;
    const password = document.querySelector('#password').value;
    try { localStorage.setItem(KEEP_LOGIN_KEY, document.querySelector('#keepLogin').checked ? '1' : '0'); } catch {}
    const auth = await fetch(`${config.supabaseUrl}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: config.supabasePublishableKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
    if (!auth.ok) throw new Error('이메일 또는 비밀번호를 확인하세요.');
    const session = await auth.json();
    await completeLogin(session);
    loginDialog.close();
  } catch (error) { message.textContent = error.message; }
});

document.querySelector('#addSaleItem').addEventListener('click', () => {
  const selected = products.find((product) => product.code === saleProductValue.value);
  const quantity = Number(document.querySelector('#saleQuantity').value);
  const salePriceInput = document.querySelector('#salePrice');
  const price = Number(salePriceInput.value);
  if (!selected) {
    saleProductSearch.focus();
    const typed = saleProductSearch.value.trim();
    if (typed && !getSuggestedProducts(typed).length) {
      setSaleProductHint(UNREGISTERED_PRODUCT_NOTICE, true);
      document.querySelector('#saleMessage').textContent = UNREGISTERED_PRODUCT_NOTICE;
    } else {
      setSaleProductHint('목록에서 상품을 하나 선택해 주세요.');
    }
    return;
  }
  if (!Number.isFinite(quantity) || quantity <= 0) { document.querySelector('#saleMessage').textContent = '수량은 0보다 큰 숫자로 입력해 주세요.'; document.querySelector('#saleQuantity').focus(); return; }
  if (salePriceInput.value === '' || !Number.isFinite(price) || price < 0) { salePriceInput.focus(); setSaleProductHint('판매가를 입력해 주세요.'); return; }
  if (saleUnitCostState.editing && !commitSaleUnitCostEdit()) return;
  const unitCostOverride = currentProfile?.role === 'admin' && saleUnitCostState.productCode === selected.code ? saleUnitCostState.overrideCost : null;
  const petLabel = salePetSearch.value.trim();
  const petId = petLabel ? salePetDirectory.get(petLabel) || null : null;
  if (petLabel && !petId) { salePetSearch.focus(); document.querySelector('#saleMessage').textContent = '반려동물 이름을 추천 목록에서 눌러 선택해 주세요. 연결하지 않으려면 이름을 지워주세요.'; return; }
  const existing = saleItems.find((item) => item.id === selected.id && item.petId === petId && item.sale_price === price);
  if (existing) {
    existing.quantity += quantity;
    if (unitCostOverride != null) existing.unitCostOverride = unitCostOverride;
  } else {
    saleItems.push({ ...selected, sale_price: price, quantity, petId, petLabel: petId ? petLabel : null, unitCostOverride });
  }
  rememberProduct(selected);
  renderSale();
  saleProductValue.value = '';
  saleProductSearch.value = '';
  document.querySelector('#saleQuantity').value = 1;
  salePriceInput.value = '';
  setSaleUnitCost(null);
  setSaleProductHint('다음 상품을 입력하세요. 최근 선택 상품은 입력창을 누르면 다시 표시됩니다.');
  saleProductSearch.focus();
});

document.querySelector('#addPurchaseItem').addEventListener('click', () => {
  const product = findPurchaseProduct();
  const quantity = Number(purchaseQuantity.value);
  const unitCost = Number(purchaseUnitCost.value);
  const message = document.querySelector('#purchaseMessage');
  if (!product) { purchaseProductSearch.focus(); message.textContent = '추천 목록에서 상품을 하나 선택해 주세요.'; return; }
  if (!Number.isFinite(quantity) || quantity <= 0) { message.textContent = '수량은 0보다 큰 숫자로 입력해 주세요.'; purchaseQuantity.focus(); return; }
  if (!Number.isFinite(unitCost) || unitCost < 0 || purchaseUnitCost.value === '') { purchaseUnitCost.focus(); return; }
  const existing = purchaseItems.find((item) => item.id === product.id && item.unitCost === unitCost && item.lotNo === purchaseLotNo.value.trim() && item.expiryDate === purchaseExpiryDate.value);
  if (existing) existing.quantity += quantity;
  else purchaseItems.push({ id: product.id, name: product.name, quantity, unitCost, lotNo: purchaseLotNo.value.trim(), expiryDate: purchaseExpiryDate.value });
  renderPurchase();
  purchaseProductSearch.value = '';
  purchaseProductValue.value = '';
  purchaseProductHint.textContent = '상품명·코드·초성을 입력하거나 입력창을 눌러 추천 상품을 확인하세요.';
  purchaseQuantity.value = 1;
  purchaseUnitCost.value = '';
  purchaseLotNo.value = '';
  purchaseExpiryDate.value = '';
  message.textContent = '입고 목록에 담았습니다. 다음 상품을 입력하세요.';
  purchaseProductSearch.focus();
});

purchaseUnitCost.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') { event.preventDefault(); document.querySelector('#addPurchaseItem').click(); }
});

document.querySelector('#saleQuantity').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    document.querySelector('#salePrice').focus();
    document.querySelector('#salePrice').select();
  }
});

document.querySelector('#salePrice').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    document.querySelector('#addSaleItem').click();
  }
});

// Lock the current form until its request finishes; preserve pre-existing disabled controls.
function lockSubmission(selector, button, label) {
  const section = document.querySelector(selector);
  const controls = [...section.querySelectorAll('input,select,button,textarea')].filter((control) => !control.disabled);
  const originalLabel = button.textContent;
  controls.forEach((control) => { control.disabled = true; });
  section.setAttribute('aria-busy', 'true');
  button.textContent = label;
  return () => {
    controls.forEach((control) => { if (control.isConnected) control.disabled = false; });
    section.removeAttribute('aria-busy');
    button.textContent = originalLabel;
  };
}
let lastSaleAttempt = null;

// ---------- 판매 한 건의 광고 유입 정보(광고 효율 분석용, 선택 입력) ----------
// 아무것도 고르지 않으면 저장하지 않는다(기존처럼 "미확인"). 고객 이름·전화번호는 저장하지 않는다.
const SALE_AD_SOURCES = [['none', '없음'], ['naver', '네이버'], ['daangn', '당근'], ['other', '기타']];
const SALE_AD_REGIONS = ['강동구', '하남시', '구리시', '성남시', '광주시', '남양주시', '양평군', '기타'];
const SALE_AD_CONFIDENCE = [['direct', '직접 확인'], ['estimated', '직원 추정'], ['unknown', '미확인']];

function saleAdPressed(container, predicate) {
  container.querySelectorAll('.msg-choice').forEach((button) => button.setAttribute('aria-pressed', String(predicate(button.dataset.value))));
}
function saleAdMakeChips(container, options, getValue, setValue) {
  container.replaceChildren(...options.map(([value, label]) => {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'msg-choice'; button.textContent = label; button.dataset.value = value;
    button.addEventListener('click', () => { setValue(value); saleAdPressed(container, (v) => v === getValue()); updateSaleAdUi(); });
    return button;
  }));
  saleAdPressed(container, (v) => v === getValue());
}
function updateSaleAdUi() {
  const isAd = saleAd.source !== 'none';
  document.querySelector('#saleAdConfidenceWrap').hidden = !isAd;
  if (!isAd) saleAd.confidence = 'unknown';
  saleAdPressed(document.querySelector('#saleAdConfidence'), (v) => v === saleAd.confidence);
  saleAdPressed(document.querySelector('#saleAdSource'), (v) => v === saleAd.source);
  saleAdPressed(document.querySelector('#saleAdRegion'), (v) => v === saleAd.region);
}
function resetSaleAd() {
  saleAd.source = 'none'; saleAd.region = ''; saleAd.confidence = 'unknown';
  document.querySelector('#saleAdCode').value = '';
  if (saleAdPanel) saleAdPanel.open = false;
  updateSaleAdUi();
}
function initSaleAd() {
  if (!saleAdPanel) return;
  saleAdMakeChips(document.querySelector('#saleAdSource'), SALE_AD_SOURCES, () => saleAd.source, (v) => { saleAd.source = v; });
  saleAdMakeChips(document.querySelector('#saleAdRegion'), SALE_AD_REGIONS.map((r) => [r, r]), () => saleAd.region, (v) => { saleAd.region = saleAd.region === v ? '' : v; });
  saleAdMakeChips(document.querySelector('#saleAdConfidence'), SALE_AD_CONFIDENCE, () => saleAd.confidence, (v) => { saleAd.confidence = v; });
  updateSaleAdUi();
}
// 판매 목록을 비우기 전에 값을 모아 둔다. 고른 것이 없으면 null.
function collectSaleAd() {
  const code = document.querySelector('#saleAdCode').value.trim();
  if (saleAd.source === 'none' && !saleAd.region && !code) return null;
  return { source_platform: saleAd.source, region: saleAd.region || null, ad_code: code || null, confidence: saleAd.source === 'none' ? 'unknown' : saleAd.confidence };
}
async function saveSaleAd(saleId, info) {
  try {
    const response = await api('sale_ad_attribution', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ sale_id: saleId, ...info, updated_by: currentUser?.id || null }) });
    return response.ok;
  } catch { return false; }
}
initSaleAd();

saleVisitRecord.addEventListener('input', () => { saleVisitManual = true; }); // 직접 고치거나 지우면 자동 채우기를 멈춘다

// 진료기록 한 건을 저장한다(판매와는 별개). 성공하면 true.
async function saveSaleVisit(petId, date, record, detail) {
  try {
    const response = await api('rpc/rpc_add_pet_visit', {
      method: 'POST',
      body: JSON.stringify({ p_pet_id: petId, p_visit_date: date || null, p_record: record, p_detail: detail || null })
    });
    return response.ok;
  } catch { return false; }
}

// 진료기록 저장 결과를 화면에 반영한다. saleDone이면 판매는 이미 저장된 상태다.
async function finishSaleVisit(petId, date, record, detail, saleDone) {
  const message = document.querySelector('#saleMessage');
  if (await saveSaleVisit(petId, date, record, detail)) {
    saleVisitPetId = petId; resetSaleVisit();
    message.textContent = saleDone ? `${message.textContent} 진료기록도 저장했습니다.` : '진료기록이 저장되었습니다.';
    if (petId === selectedPetId) { await showPetDetail(petId); loadPetVisitSuggestions(); }
    return;
  }
  saleVisitRecord.value = record; saleVisitDetail.value = detail || ''; saleVisitManual = true; // 실패해도 적은 내용은 그대로 둔다
  saleVisitRetryDate = date;
  saleVisitRetry.hidden = false;
  message.textContent = saleDone ? '판매는 저장되었습니다. 진료기록은 저장하지 못했습니다. [진료기록 다시 저장]을 눌러 주세요.' : '진료기록은 저장하지 못했습니다. [진료기록 다시 저장]을 눌러 주세요.';
}

saleVisitRetry.addEventListener('click', async () => {
  const record = saleVisitRecord.value.trim();
  if (!record || !selectedPetId || salePanelMode !== 'pet') return;
  saleVisitRetry.disabled = true;
  try { await finishSaleVisit(selectedPetId, saleVisitRetryDate || saleDate.value, record, saleVisitDetail.value.trim(), false); }
  finally { saleVisitRetry.disabled = false; }
});

document.querySelector('#submitSale').addEventListener('click', async () => {
  const message = document.querySelector('#saleMessage');
  const button = document.querySelector('#submitSale');
  if (button.disabled) return;
  const visitPetId = salePanelMode === 'pet' ? selectedPetId : null; // 진료기록은 반려동물을 연 화면에서만 같이 저장한다
  const visitRecord = visitPetId ? saleVisitRecord.value.trim() : '';
  const visitDetail = visitPetId ? saleVisitDetail.value.trim() : '';
  if (saleItems.length === 0 && !visitRecord) { message.textContent = visitPetId ? '판매할 상품을 담거나 진료기록을 적어 주세요.' : '판매할 상품을 목록에 담아 주세요.'; return; }
  if (!saleDate.value || saleDate.value > getLocalDate()) { message.textContent = '판매일은 오늘 또는 이전 날짜를 선택해 주세요.'; saleDate.focus(); return; }
  const visitDate = saleDate.value;
  const hadSale = saleItems.length > 0;
  const release = lockSubmission('#petSalePanel', button, hadSale ? '저장 중…' : '진료기록 저장 중…');
  try {
    if (hadSale) {
      const costOverrides = currentProfile?.role === 'admin'
        ? saleItems.filter((item) => item.unitCostOverride != null).map((item) => ({ id: item.id, unitCost: item.unitCostOverride }))
        : [];
      const payload = {
        p_payment_method: document.querySelector('#paymentMethod').value,
        p_items: saleItems.map((item) => {
          const row = { product_id: item.id, quantity: item.quantity, pet_id: item.petId || null, unit_price: item.sale_price };
          if (currentProfile?.role === 'admin' && item.unitCostOverride != null) row.unit_cost = item.unitCostOverride;
          return row;
        }),
        p_sold_at: saleDate.value
      };
      const signature = JSON.stringify({ ...payload, saleDate: saleDate.value });
      if (lastSaleAttempt?.signature !== signature) lastSaleAttempt = { signature, key: crypto.randomUUID() };
      payload.p_idempotency_key = lastSaleAttempt.key;
      const response = await fetch(`${config.supabaseUrl}/rest/v1/rpc/rpc_create_sale`, {
        method: 'POST',
        headers: { apikey: config.supabasePublishableKey, Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!response.ok) {
        throw new Error([401, 403].includes(response.status) ? '로그인 상태와 판매 등록 권한을 확인해 주세요. 판매 목록은 보관했습니다.' : '판매를 등록하지 못했습니다. 재고 수량·판매일·금액을 확인해 주세요. 판매 목록은 보관했습니다.');
      }
      const saleId = await response.json();
      lastSaleAttempt = null;
      const nextDueJobs = collectSaleNextDue(payload.p_sold_at); // 목록을 비우기 전에 저장할 다음 알림일을 모아 둔다
      const adInfo = collectSaleAd(); // 광고 유입 정보도 같이 모아 둔다(고른 것이 없으면 null)
      const customerInfo = collectSaleCustomer(); // 손님 이름·전화(반려동물 없이 판매할 때만, 비면 null)
      saleItems = []; renderSale(); resetSaleAd();
      resetSaleCustomer();
      if (salePanelMode === 'nopet') applySalePet(''); // 반려동물을 고른 화면에서는 같은 아이로 계속 판매할 수 있게 둔다
      else syncSalePetTarget();
      if (selectedPetId) { refreshPetPurchases(selectedPetId); loadPetOwnerPurchases(selectedPetId); }
      try {
        await Promise.all([refreshProductsAfterSale(), loadDashboard(), prepareSalesHistory(payload.p_sold_at.slice(0, 7)), refreshAnalyticsData()]);
        if (costOverrides.length) {
          for (const ov of costOverrides) {
            const refreshed = products.find((p) => p.id === ov.id);
            if (!refreshed || Number(getProductCost(refreshed)?.purchase_price) !== Number(ov.unitCost)) {
              await saveProductUnitCost(ov.id, ov.unitCost).catch(() => {});
            }
          }
          renderCostLookup(costLookupSearch.value);
        }
        message.textContent = `판매가 등록되었습니다. 판매 번호: ${saleId} · 대시보드와 판매 내역에 반영되었습니다.`;
      } catch {
        message.textContent = `판매가 등록되었습니다. 판매 번호: ${saleId} · 대시보드는 새로고침 후 확인해 주세요.`;
      }
      if (adInfo && !(await saveSaleAd(saleId, adInfo))) message.textContent += ' 광고 유입 정보는 저장하지 못했어요. 판매는 정상 등록됐어요.';
      if (customerInfo && !(await attachSaleCustomer(saleId, customerInfo))) message.textContent += ' 판매는 저장되었습니다. 손님 연결만 하지 못했습니다.';
      if (nextDueJobs.length) {
        const result = await saveSaleNextDue(nextDueJobs, payload.p_sold_at); // 실패해도 판매 결과는 그대로 두고 안내만 덧붙인다
        if (result.failed) message.textContent += ` 다음 알림일 ${result.failed}건은 저장하지 못했어요. 나중에 다시 확인해 주세요.`;
      }
    }
    if (visitRecord) await finishSaleVisit(visitPetId, visitDate, visitRecord, visitDetail, hadSale);
  } catch (error) { message.textContent = error instanceof TypeError ? '연결이 끊겨 판매 결과를 확인하지 못했습니다. 이 화면을 새로고침하지 말고 같은 목록으로 다시 등록해 주세요.' : error.message; }
  finally { release(); }
});

document.querySelector('#submitPurchase').addEventListener('click', async () => {
  const message = document.querySelector('#purchaseMessage');
  const button = document.querySelector('#submitPurchase');
  if (button.disabled) return;
  if (!purchaseSupplier.value) { purchaseSupplier.focus(); message.textContent = '거래처를 선택해 주세요.'; return; }
  if (!purchaseDate.value) { purchaseDate.focus(); return; }
  if (!purchaseItems.length) { purchaseProductSearch.focus(); message.textContent = '입고할 상품을 목록에 담아 주세요.'; return; }
  const release = lockSubmission('#purchases', button, '입고 등록 중…');
  try {
    const response = await fetch(`${config.supabaseUrl}/rest/v1/rpc/rpc_receive_purchase`, {
      method: 'POST',
      headers: { apikey: config.supabasePublishableKey, Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_supplier_id: Number(purchaseSupplier.value), p_purchased_at: purchaseDate.value, p_items: purchaseItems.map((item) => ({ product_id: item.id, quantity: item.quantity, unit_cost: item.unitCost, lot_no: item.lotNo, expiry_date: item.expiryDate })) })
    });
    if (!response.ok) {
      throw new Error([401, 403].includes(response.status) ? '로그인 상태와 입고 등록 권한을 확인해 주세요. 입고 목록은 보관했습니다.' : '입고를 등록하지 못했습니다. 거래처·수량·단가를 확인해 주세요. 입고 목록은 보관했습니다.');
    }
    const purchaseId = await response.json();
    try { localStorage.setItem(LAST_SUPPLIER_KEY, purchaseSupplier.value); } catch { /* 저장 불가 시 무시 */ }
    purchaseItems = []; renderPurchase();
    try {
      await Promise.all([refreshProductsAfterSale(), loadDashboard(), refreshAnalyticsData()]);
      renderCostLookup(costLookupSearch.value);
      message.textContent = `입고가 등록되었습니다. 입고 번호: ${purchaseId} · 재고와 매입단가를 갱신했습니다.`;
    } catch {
      message.textContent = `입고가 등록되었습니다. 입고 번호: ${purchaseId} · 화면 갱신이 늦어지고 있습니다. 다시 등록하지 말고 새로고침해 확인하세요.`;
    }
  } catch (error) { message.textContent = error instanceof TypeError ? '입고 결과를 확인하지 못했습니다. 다시 등록하기 전에 새로고침하여 재고와 매입단가를 확인하세요.' : error.message; }
  finally { release(); }
});

// ---------- 메시지 발송: 접종 안내 문구를 만들고 QR로 폰 문자 앱에 넘긴다 ----------
// 서버·외부 업체 없이 이 화면 안에서만 동작한다. 폰 카메라로 QR을 비추면 문자 앱에 번호와 문구가 채워지고, 전송은 폰에서 누른다.
const msgPetSearch = document.querySelector('#msgPetSearch');
const msgPetSuggestions = document.querySelector('#msgPetSuggestions');
const msgLastVaccine = document.querySelector('#msgLastVaccine');
const msgPhone = document.querySelector('#msgPhone');
const msgTypeChoices = document.querySelector('#msgTypeChoices');
const msgVaccineStep = document.querySelector('#msgVaccineStep');
const msgVaccineChoices = document.querySelector('#msgVaccineChoices');
const msgVaccineOther = document.querySelector('#msgVaccineOther');
const msgDateStep = document.querySelector('#msgDateStep');
const msgDueDate = document.querySelector('#msgDueDate');
const msgDueQuick = document.querySelector('#msgDueQuick');
const msgPastWarning = document.querySelector('#msgPastWarning');
const msgTimeStep = document.querySelector('#msgTimeStep');
const msgTime = document.querySelector('#msgTime');
const msgText = document.querySelector('#msgText');
const msgTokenButtons = document.querySelector('#msgTokenButtons');
const msgSpeak = document.querySelector('#msgSpeak');
const msgSpeakHint = document.querySelector('#msgSpeakHint');
const msgPetSpeak = document.querySelector('#msgPetSpeak');
const msgPetSpeakHint = document.querySelector('#msgPetSpeakHint');
const msgSavePhrase = document.querySelector('#msgSavePhrase');
const msgSavedPhrases = document.querySelector('#msgSavedPhrases');
const msgCounter = document.querySelector('#msgCounter');
const msgQr = document.querySelector('#msgQr');
const msgQrHint = document.querySelector('#msgQrHint');
const msgClinicName = document.querySelector('#msgClinicName');
const msgClinicPhone = document.querySelector('#msgClinicPhone');
const msgClinicHint = document.querySelector('#msgClinicHint');
const msgClinicPhoneOn = document.querySelector('#msgClinicPhoneOn');
const msgHistoryView = document.querySelector('#msgHistoryView');
const msgHistorySummary = document.querySelector('#msgHistorySummary');
const msgPrefBox = document.querySelector('#msgPref');
const msgPrefStatus = document.querySelector('#msgPrefStatus');
const msgPrefWarning = document.querySelector('#msgPrefWarning');
const msgPrefConsent = document.querySelector('#msgPrefConsent');
const msgPrefOptout = document.querySelector('#msgPrefOptout');
const msgPrefClear = document.querySelector('#msgPrefClear');
const msgPrefConfirm = document.querySelector('#msgPrefConfirm');
const msgPrefConfirmText = document.querySelector('#msgPrefConfirmText');
const msgPrefConfirmYes = document.querySelector('#msgPrefConfirmYes');
const msgPrefConfirmNo = document.querySelector('#msgPrefConfirmNo');
const msgUnsentPrompt = document.querySelector('#msgUnsentPrompt');
const msgUnsentText = document.querySelector('#msgUnsentText');
const msgUnsentYes = document.querySelector('#msgUnsentYes');
const msgUnsentNo = document.querySelector('#msgUnsentNo');
const msgSent = document.querySelector('#msgSent');
const msgSentNote = document.querySelector('#msgSentNote');
const msgDupHint = document.querySelector('#msgDupHint');
const msgHistoryRange = document.querySelector('#msgHistoryRange');
const msgHistoryStatus = document.querySelector('#msgHistoryStatus');
const msgHistorySearch = document.querySelector('#msgHistorySearch');
const msgHistoryList = document.querySelector('#msgHistoryList');
const msgHistoryEmpty = document.querySelector('#msgHistoryEmpty');
const msgPrefList = document.querySelector('#msgPrefList');
const msgPrefListEmpty = document.querySelector('#msgPrefListEmpty');

const MSG_CLINIC_KEY = 'messagingClinicProfile';
const MSG_PHRASES_KEY = 'messagingSavedPhrases';
const MSG_MAX_PHRASES = 10;
const MSG_OTHER_VACCINE = '__other__';
let msgType = 'vaccine';
let msgVaccine = '종합백신';
let msgPetLabel = '';
let msgPetName = '';
let msgRequestVersion = 0;
let msgActiveIndex = -1;
let msgPetId = null; // 지금 고른 반려동물 번호
let msgOwnerId = null; // 그 보호자 번호
let msgPref = null; // 그 보호자의 안내 수신 상태(없으면 미확인)
let msgPending = null; // 지금 QR로 보여 주는 문자와 기록 여부
let msgSentRows = []; // 이 반려동물에게 이미 보낸 기록(이미 보냈어요 안내용)
const msgUnsentQueue = []; // 기록 없이 넘어간 문자들(보냈나요? 확인 대기)
let msgHistoryRows = [];
let msgHistoryRangeId = '30d';
let msgHistoryStatusId = 'sent'; // 기본은 보낸 문자만 보여 준다(되돌린 것은 '되돌린 것까지'를 눌러야 보인다)
let msgHistoryViewId = 'date';
const MSG_HISTORY_VIEWS = [{ id: 'date', label: '날짜별' }, { id: 'owner', label: '보호자·반려동물별' }];
let msgTextEdited = false; // 직원이 문구를 직접 고쳤는지
let msgPhoneEdited = false; // 직원이 번호를 직접 고쳤는지
let msgLastDue = ''; // 직전 날짜 값(바뀔 때 옛 날짜가 문구에 남았는지 확인하려고 기억)
const msgStale = new Set(); // 바뀌기 전의 반려동물 이름·날짜 표기. 문구에 남아 있으면 QR을 만들지 않는다.

function msgStorageGet(key, fallback, isValid) {
  try {
    const raw = localStorage.getItem(key);
    const value = raw ? JSON.parse(raw) : fallback;
    return !isValid || isValid(value) ? value : fallback;
  } catch { return fallback; }
}
const msgIsObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const msgIsPhraseList = (value) => Array.isArray(value) && value.every((item) => typeof item === 'string');
function msgStorageSet(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* 저장이 막혀 있어도 화면은 그대로 동작한다 */ }
}

function msgMakeChoice(label, onClick, extraClass = '') {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `msg-choice ${extraClass}`.trim();
  button.textContent = label;
  button.addEventListener('click', onClick);
  return button;
}
function msgSetPressed(container, predicate) {
  container.querySelectorAll('.msg-choice').forEach((button) => button.setAttribute('aria-pressed', String(predicate(button))));
}

// 날짜를 바꿀 때 옛 날짜 표기를 기억해 두었다가, 문구에 그대로 남아 있으면 QR을 막는다.
function msgSetDue(value) {
  if (msgLastDue && msgLastDue !== value) msgStale.add(MessagingCore.formatDueDate(msgLastDue, getLocalDate()));
  msgLastDue = value;
  msgDueDate.value = value;
}

function msgCurrentVaccineName() {
  return msgVaccine === MSG_OTHER_VACCINE ? msgVaccineOther.value.trim() : msgVaccine;
}

function msgRefreshText(keepEdits = false) {
  if (msgType === 'custom') return; // 직접 쓰는 문구는 입력 값이 바뀌어도 덮어쓰지 않는다
  if (keepEdits && msgTextEdited) return; // 병원 정보처럼 자주 안 바뀌는 값은 직원이 고친 문구를 지우지 않는다
  msgTextEdited = false;
  msgText.value = MessagingCore.buildMessageText({
    type: msgType, clinicName: msgClinicName.value.trim(), clinicPhone: msgClinicPhoneOn.checked ? msgClinicPhone.value.trim() : '',
    petName: msgPetName, vaccineName: msgCurrentVaccineName(), dueDate: msgDueDate.value, time: msgTime.value, today: getLocalDate()
  });
}

function msgShowQrMessage(hint) {
  msgQr.replaceChildren();
  delete msgQr.dataset.payload;
  msgQrHint.textContent = hint;
  msgPending = null;
  msgSent.hidden = true;
  msgSentNote.textContent = '';
  msgDupHint.hidden = true;
}

function msgRefreshQr() {
  const today = getLocalDate();
  msgPastWarning.hidden = !(msgDueDate.value && MessagingCore.isPast(msgDueDate.value, today));
  msgClinicHint.hidden = Boolean(msgClinicName.value.trim());

  const filled = MessagingCore.fillTokens(msgText.value, {
    petName: msgPetName, dueDate: msgDueDate.value, clinicName: msgClinicName.value.trim(), today
  });
  const check = MessagingCore.checkQr(msgPhone.value, filled);
  const charCount = [...filled].length;
  const spare = Math.max(0, Math.floor((check.maxBytes - check.bytes) / 3));
  msgCounter.textContent = !filled.trim() ? '' : check.reason === 'too-long'
    ? `현재 ${charCount}글자 · 너무 길어요. 조금 줄여 주세요.`
    : `현재 ${charCount}글자 · 한글로 약 ${spare}글자 더 쓸 수 있어요.`;

  if (!msgText.value.trim()) return msgShowQrMessage(msgType === 'custom' ? '문구를 입력해 주세요.' : '반려동물과 날짜를 고르면 여기에 QR이 나타나요.');
  const currentDue = msgDueDate.value ? MessagingCore.formatDueDate(msgDueDate.value, today) : '';
  [...msgStale].forEach((item) => {
    if (!msgText.value.includes(item) || item === currentDue || (msgPetName && msgPetName.includes(item))) msgStale.delete(item);
  });
  if (msgStale.size) return msgShowQrMessage('문구에 이전 반려동물 이름이나 날짜가 남아 있어요. 확인하고 고쳐 주세요.');
  const unfilled = MessagingCore.findUnfilledTokens(filled);
  if (unfilled.length) return msgShowQrMessage(`문구에 아직 채워지지 않은 ${unfilled.join(' ')} 부분이 있어요. 날짜나 병원 정보를 넣어 주세요.`);
  if (check.reason === 'bad-phone') return msgShowQrMessage(msgPhone.value.trim() ? '받는 번호를 확인해 주세요. 휴대전화 번호만 보낼 수 있어요.' : '반려동물을 고르거나 받는 번호를 입력해 주세요.');
  if (check.reason === 'empty-text') return msgShowQrMessage('문구를 입력해 주세요.');
  if (check.reason === 'too-long') return msgShowQrMessage('문구가 길어서 QR을 만들 수 없어요. 조금 줄여 주세요.');

  const payload = MessagingCore.toQrText(MessagingCore.normalizeMobile(msgPhone.value), filled);
  msgQr.innerHTML = QrCode.toSvg(QrCode.encode(payload).modules);
  msgQr.dataset.payload = payload;
  msgQrHint.textContent = '폰 카메라로 이 QR을 비추세요. 문자 앱이 열리면 내용을 확인하고 전송을 눌러 주세요.';

  // 같은 문구·반려동물·종류·날짜면 같은 기록 대상으로 보고, 바뀌면 새 대상(새 키)으로 본다.
  const candidate = msgCandidate; // 알림 후보에서 열었다면 그 후보와 같은 건으로 기록한다
  const dueOn = candidate ? candidate.dueOn : (msgType === 'vaccine' || msgType === 'reservation') && msgDueDate.value ? msgDueDate.value : null;
  const signature = JSON.stringify([msgPetId, msgType, dueOn, filled, MessagingCore.normalizeMobile(msgPhone.value), candidate ? candidate.refKey : null]); // 번호는 같은지 비교만 하고 저장하지 않는다
  if (!msgPending || msgPending.signature !== signature) {
    msgPending = { signature, clientKey: msgNewKey(), petId: msgPetId, petLabel: msgPetLabel, type: msgType, dueOn, text: filled, logged: false, recordId: null, shownAt: Date.now(), logKind: candidate ? candidate.kind : 'manual', logRef: candidate ? candidate.refKey : msgType };
  }
  msgSent.hidden = false;
  msgSent.disabled = msgPending.logged;
  msgSentNote.textContent = msgPending.logged ? '기록했어요 ✔ 아래 알림 이력에서 확인할 수 있어요.' : '폰에서 전송한 뒤 눌러 주세요.';
  msgUpdateDupHint();
}

function msgRefreshAll(keepEdits = false) { msgRefreshText(keepEdits); msgRefreshQr(); }

function msgUpdateTypeUi() {
  msgVaccineStep.hidden = msgType !== 'vaccine';
  msgDateStep.hidden = msgType === 'aftercare';
  msgTimeStep.hidden = msgType !== 'reservation';
  msgTokenButtons.hidden = msgType !== 'custom';
  msgSavePhrase.hidden = msgType !== 'custom';
  msgSpeak.hidden = !MsgSpeechRecognition; // 문구는 어떤 종류에서도 고칠 수 있으니 말로도 넣을 수 있게 한다
  msgSpeakHint.hidden = msgSpeak.hidden;
  msgSavedPhrases.hidden = msgType !== 'custom' || !msgSavedPhrases.childElementCount;
  msgSetPressed(msgTypeChoices, (button) => button.dataset.type === msgType);
}

// ---- 반려동물 고르기 (판매 관리와 같은 초성 검색 + 카드 클릭) ----
function msgCloseSuggestions() {
  msgActiveIndex = -1;
  msgPetSuggestions.hidden = true;
  msgPetSearch.setAttribute('aria-expanded', 'false');
  msgPetSearch.removeAttribute('aria-activedescendant');
}

function msgRenderSuggestions(keyword = '') {
  const labels = [...salePetDirectory.keys()].sort((a, b) => a.localeCompare(b, 'ko'));
  const matched = (keyword.trim() ? labels.filter((label) => matchesKoreanText(label, keyword)) : labels).slice(0, 8);
  msgActiveIndex = -1;
  msgPetSuggestions.replaceChildren();
  msgPetSearch.setAttribute('aria-expanded', 'true');
  if (!matched.length) {
    const empty = document.createElement('p');
    empty.className = 'suggestion-empty';
    empty.textContent = '일치하는 반려동물이 없습니다. 이름이나 초성을 다시 입력해 주세요.';
    msgPetSuggestions.append(empty);
  }
  matched.forEach((label, index) => {
    const option = document.createElement('button');
    option.type = 'button';
    option.className = 'product-suggestion';
    option.id = `msg-pet-option-${index}`;
    option.setAttribute('role', 'option');
    option.textContent = label;
    option.addEventListener('mousedown', (event) => event.preventDefault());
    option.addEventListener('click', () => msgSelectPet(label));
    msgPetSuggestions.append(option);
  });
  msgPetSuggestions.hidden = false;
}

function msgMoveSuggestion(step) {
  const options = [...msgPetSuggestions.querySelectorAll('.product-suggestion')];
  if (!options.length) return;
  msgActiveIndex = msgActiveIndex < 0 ? (step > 0 ? 0 : options.length - 1) : (msgActiveIndex + step + options.length) % options.length;
  options.forEach((option, index) => option.classList.toggle('active', index === msgActiveIndex));
  msgPetSearch.setAttribute('aria-activedescendant', options[msgActiveIndex].id);
  options[msgActiveIndex].scrollIntoView({ block: 'nearest' });
}

function msgClearPet() {
  msgCapturePending(); // 기록 없이 넘어가는 문자가 있으면 "보냈나요?"를 묻는다
  msgCandidate = null;
  msgRequestVersion += 1; // 아직 도착하지 않은 이전 응답은 무시한다
  msgPetId = null;
  msgOwnerId = null;
  msgPref = null;
  msgSentRows = [];
  msgRenderPref();
  if (msgPetName) msgStale.add(msgPetName);
  if (msgPetLabel) msgSetDue(''); // 날짜는 반려동물마다 다르므로 다른 반려동물을 고르면 다시 고르게 한다
  msgPhoneEdited = false;
  msgPetLabel = '';
  msgPetName = '';
  msgPhone.value = '';
  msgLastVaccine.hidden = true;
  msgLastVaccine.textContent = '';
}

async function msgSelectPet(label) {
  msgPetSearch.value = label;
  msgCloseSuggestions();
  if (msgPetId !== null && salePetDirectory.get(label) === msgPetId) return; // 같은 반려동물을 다시 골랐으면 그대로 둔다
  msgClearPet();
  msgRefreshAll();
  const petId = salePetDirectory.get(label);
  if (!petId) return;
  msgPetLabel = label;
  msgPetId = petId;
  const version = msgRequestVersion;
  try {
    const [detailResponse, visitResponse, sentResponse, ownerResponse] = await Promise.all([
      api('rpc/rpc_get_pet_detail', { method: 'POST', body: JSON.stringify({ p_pet_id: petId }) }),
      api(`pet_visits?select=visit_date,record&pet_id=eq.${petId}&order=visit_date.desc.nullslast&limit=30`),
      api(`reminder_log?select=id,created_at,kind,ref_key,due_on,status,message_text,pet_id&pet_id=eq.${petId}&status=eq.sent&order=created_at.desc&limit=100`),
      api(`pets?select=owner_id&id=eq.${petId}`)
    ]);
    if (!detailResponse.ok) throw new Error('detail');
    const [detail] = await detailResponse.json();
    if (version !== msgRequestVersion) return;
    if (!detail) return msgShowQrMessage('보호자 정보를 찾지 못했어요. 다시 골라 주세요.');
    const visits = visitResponse.ok ? await visitResponse.json() : [];
    const sentRows = sentResponse.ok ? await sentResponse.json() : [];
    const ownerRows = ownerResponse.ok ? await ownerResponse.json() : [];
    if (version !== msgRequestVersion) return;
    const ownerId = ownerRows[0] ? ownerRows[0].owner_id : null;
    let pref = null;
    if (ownerId !== null) {
      const prefResponse = await api(`owner_reminder_pref?select=status,status_on,method&owner_id=eq.${ownerId}`);
      pref = prefResponse.ok ? (await prefResponse.json())[0] || null : null;
      if (version !== msgRequestVersion) return;
    }
    msgPetName = detail.pet_name;
    msgSentRows = sentRows;
    msgOwnerId = ownerId;
    msgPref = pref;
    msgRenderPref();
    if (!msgPhoneEdited) {
      const normalized = MessagingCore.normalizeMobile(detail.owner_phone);
      msgPhone.value = normalized ? formatOwnerPhone(normalized) : String(detail.owner_phone ?? '');
    }
    const lastVaccine = visits.find((visit) => visit.record && isVaccineText(visit.record));
    if (lastVaccine) {
      msgLastVaccine.textContent = `마지막 접종 기록: ${lastVaccine.visit_date || '날짜 모름'} ${lastVaccine.record.slice(0, 40)}`;
      msgLastVaccine.hidden = false;
    }
    msgRefreshAll();
  } catch {
    if (version !== msgRequestVersion) return;
    msgShowQrMessage('보호자 정보를 불러오지 못했어요. 다시 골라 주세요.');
  }
}

// ---- 보낸 문자 기록(알림 이력) · 안 보낸 문자 확인 · 이미 보냈어요 안내 ----
function msgNewKey() {
  if (window.crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

// 같은 건(같은 반려동물·종류·예정일)을 이미 보냈으면 알려 준다. 막지는 않는다.
function msgUpdateDupHint() {
  const pending = msgPending;
  if (!pending || pending.logged || pending.petId === null || pending.petId !== msgPetId) { msgDupHint.hidden = true; return; }
  const found = MessagingCore.findSameSend(msgSentRows, { petId: pending.petId, refKey: pending.type, dueOn: pending.dueOn, today: getLocalDate() });
  if (!found) { msgDupHint.hidden = true; return; }
  const [, month, day] = MessagingCore.toKstDate(found.created_at).split('-').map(Number);
  msgDupHint.textContent = `${month}월 ${day}일에 같은 안내를 이미 보냈어요. 그래도 보낼 수 있어요.`;
  msgDupHint.hidden = false;
}

async function msgRecordSend(pending, status) {
  try {
    const response = await api('rpc/rpc_log_reminder', {
      method: 'POST',
      body: JSON.stringify({
        p_client_key: pending.clientKey, p_pet_id: pending.petId, p_kind: pending.logKind || 'manual', p_ref_key: pending.logRef || pending.type,
        p_due_on: pending.dueOn, p_status: status, p_message_text: pending.text
      })
    });
    if (!response.ok) return false;
    const id = await response.json();
    if (status === 'sent' && pending.petId !== null && pending.petId === msgPetId) {
      msgSentRows.unshift({ id, created_at: new Date().toISOString(), kind: pending.logKind || 'manual', ref_key: pending.logRef || pending.type, due_on: pending.dueOn, status, message_text: pending.text, pet_id: pending.petId });
    }
    msgLoadHistory();
    loadReminderCandidates(); // 보낸 후보는 목록·달력에서 바로 빠진다
    return id || true;
  } catch { return false; }
}

// 기록하지 않은 채 반려동물을 바꾸면 "방금 만든 문자를 보냈나요?"를 한 번 묻는다. 바꾸기 전의 문구·반려동물로 기록한다.
const MSG_UNSENT_MIN_MS = 3000; // 이 시간 이상 화면에 있던 QR만 "보냈나요?"를 묻는다(둘러보기만 한 문자는 묻지 않는다)
function msgCapturePending() {
  if (msgPending && !msgPending.logged && Date.now() - msgPending.shownAt >= MSG_UNSENT_MIN_MS) {
    msgUnsentQueue.push({ ...msgPending });
    msgShowNextUnsent();
  }
  msgPending = null;
}
function msgShowNextUnsent() {
  const next = msgUnsentQueue[0];
  if (!next) { msgUnsentPrompt.hidden = true; return; }
  const who = next.petLabel ? `${next.petLabel} · ` : '';
  const more = msgUnsentQueue.length > 1 ? ` · 남은 확인 ${msgUnsentQueue.length - 1}건` : '';
  msgUnsentText.textContent = `방금 만든 문자를 보냈나요? (${who}${MessagingCore.kindLabel('manual', next.type)}${more})`;
  msgUnsentPrompt.hidden = false;
}
let msgUnsentBusy = false;
async function msgAnswerUnsent(sent) {
  if (msgUnsentBusy) return; // 저장하는 동안 다시 눌러도 다음 문자를 건드리지 않는다
  const item = msgUnsentQueue[0];
  if (!item) return;
  msgUnsentBusy = true;
  msgUnsentYes.disabled = true;
  msgUnsentNo.disabled = true;
  try {
    if (sent && !(await msgRecordSend(item, 'sent'))) {
      msgUnsentText.textContent = `기록하지 못했어요. 다시 눌러 주세요. (${item.petLabel || '반려동물 없음'})`;
      return;
    }
    msgUnsentQueue.shift();
    msgShowNextUnsent();
  } finally {
    msgUnsentBusy = false;
    msgUnsentYes.disabled = false;
    msgUnsentNo.disabled = false;
  }
}

// ---- 보호자 안내 수신 상태 ----
let msgPrefConfirmAction = 'consent'; // 확인 줄이 무엇을 위한 것인지: 'consent'(거부 → 동의) / 'clear'(거부 표시 지우기)
function msgAskPrefConfirm(action) {
  msgPrefConfirmAction = action;
  msgPrefConfirmText.textContent = action === 'clear'
    ? '문자를 원하지 않는다는 표시를 지울까요? 지우면 다시 안내 문자 대상이 돼요.'
    : '문자를 원하지 않는다고 표시된 분이에요. 정말 바꿀까요?';
  msgPrefConfirm.hidden = false;
}

function msgRenderPref() {
  const has = msgOwnerId !== null;
  msgPrefBox.hidden = !has;
  msgPrefConfirm.hidden = true;
  if (!has) { msgPrefWarning.hidden = true; msgPrefStatus.textContent = ''; return; }
  msgPrefStatus.textContent = MessagingCore.prefLabel(msgPref);
  msgPrefWarning.hidden = !(msgPref && msgPref.status === 'optout');
  msgPrefConsent.hidden = Boolean(msgPref && msgPref.status === 'consented');
  msgPrefOptout.hidden = Boolean(msgPref && msgPref.status === 'optout');
  msgPrefClear.hidden = !msgPref;
}

async function msgSetPref(status) {
  const ownerId = msgOwnerId;
  if (ownerId === null) return;
  const method = status === 'consented' ? '구두' : null;
  let ok = false;
  try {
    const response = await api('rpc/rpc_set_reminder_pref', { method: 'POST', body: JSON.stringify({ p_owner_id: ownerId, p_status: status, p_method: method, p_note: null }) });
    ok = response.ok;
  } catch { ok = false; }
  if (ownerId !== msgOwnerId) { msgLoadPrefList(); return; } // 그 사이 다른 보호자로 바뀌었으면 화면은 건드리지 않는다
  if (!ok) { msgPrefStatus.textContent = '저장하지 못했어요. 다시 눌러 주세요.'; return; }
  msgPref = status ? { status, status_on: getLocalDate(), method } : null;
  msgRenderPref();
  msgLoadPrefList();
}

let msgPrefRows = [];
async function msgLoadPrefList() {
  try {
    const response = await api('owner_reminder_pref?select=owner_id,status,status_on,method,owner:owners(name)&order=updated_at.desc&limit=200');
    msgPrefRows = response.ok ? await response.json() : [];
  } catch { msgPrefRows = []; }
  msgPrefList.replaceChildren();
  msgPrefListEmpty.hidden = msgPrefRows.length > 0;
  msgPrefRows.forEach((row) => {
    const item = document.createElement('div');
    item.className = 'msg-pref-row';
    item.dataset.ownerId = row.owner_id;
    const name = document.createElement('strong');
    name.textContent = row.owner && row.owner.name ? row.owner.name : '보호자';
    const label = document.createElement('span');
    label.className = row.status === 'optout' ? 'msg-pref-row-label is-optout' : 'msg-pref-row-label';
    label.textContent = MessagingCore.prefLabel(row);
    let armed = false;
    const clear = msgMakeChoice('지우기', async () => {
      if (row.status === 'optout' && !armed) {
        armed = true;
        clear.textContent = '한 번 더 누르면 지워요';
        setTimeout(() => { armed = false; clear.textContent = '지우기'; }, 4000);
        return;
      }
      clear.disabled = true;
      try {
        const response = await api('rpc/rpc_set_reminder_pref', { method: 'POST', body: JSON.stringify({ p_owner_id: row.owner_id, p_status: null, p_method: null, p_note: null }) });
        if (!response.ok) { clear.disabled = false; return; }
      } catch { clear.disabled = false; return; }
      if (row.owner_id === msgOwnerId) { msgPref = null; msgRenderPref(); }
      msgLoadPrefList();
    }, 'msg-pref-row-clear');
    item.append(name, label, clear);
    msgPrefList.append(item);
  });
}

// ---- 알림 이력 (날짜별 카드) ----
let msgHistoryError = false;
async function msgLoadHistory() {
  try {
    const response = await api('reminder_log?select=id,created_at,kind,ref_key,due_on,status,message_text,pet_id,pet:pets(id,name,owner_id,owner:owners(id,name))&order=created_at.desc&limit=500');
    if (!response.ok) throw new Error('history');
    msgHistoryRows = await response.json();
    msgHistoryError = false;
  } catch { msgHistoryRows = []; msgHistoryError = true; }
  msgRenderHistory();
}

function msgPetDisplay(row) {
  if (!row.pet) return '반려동물 정보 없음';
  return `${row.pet.name}${row.pet.owner && row.pet.owner.name ? ` (${row.pet.owner.name})` : ''}`;
}

function msgShortDate(isoDate) {
  const [, month, day] = isoDate.split('-').map(Number);
  return `${month}/${day}`;
}

// mode 'date': 날짜별 보기(시각 + 반려동물(보호자)) / 'owner': 보호자별 보기(날짜·시각 + 반려동물 이름)
function msgBuildHistoryCard(row, mode = 'date') {
  const card = document.createElement('article');
  card.className = 'msg-history-card';
  card.dataset.id = row.id;
  card.dataset.status = row.status;
  const head = document.createElement('div');
  head.className = 'msg-history-head';
  const time = document.createElement('span');
  time.className = 'msg-history-time';
  time.textContent = mode === 'owner'
    ? `${msgShortDate(MessagingCore.toKstDate(row.created_at))} ${MessagingCore.toKstTime(row.created_at)}`
    : MessagingCore.toKstTime(row.created_at);
  const pet = document.createElement('strong');
  pet.className = 'msg-history-pet';
  pet.textContent = mode === 'owner' ? (row.pet ? row.pet.name : '반려동물 정보 없음') : msgPetDisplay(row);
  const kind = document.createElement('span');
  kind.className = 'msg-badge msg-badge-kind';
  kind.textContent = MessagingCore.kindLabel(row.kind, row.ref_key);
  head.append(time, pet, kind);
  if (row.due_on) {
    const due = document.createElement('span');
    due.className = 'msg-history-due';
    due.textContent = `예정 ${msgShortDate(row.due_on)}`;
    head.append(due);
  }
  const status = document.createElement('span');
  status.className = `msg-badge msg-badge-${row.status}`;
  status.textContent = MessagingCore.statusLabel(row.status);
  head.append(status);

  const snippet = document.createElement('p');
  snippet.className = 'msg-history-snippet';
  snippet.textContent = String(row.message_text || '').replace(/\s+/g, ' ');
  const full = document.createElement('p');
  full.className = 'msg-history-text';
  full.hidden = true;
  full.textContent = row.message_text || '';

  const actions = document.createElement('div');
  actions.className = 'msg-choices msg-history-actions';
  const toggle = msgMakeChoice('문구 보기', () => {
    const open = full.hidden;
    full.hidden = !open;
    snippet.hidden = open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? '접기' : '문구 보기';
  }, 'msg-history-toggle');
  toggle.setAttribute('aria-expanded', 'false');
  actions.append(toggle);
  if (row.status !== 'void') {
    const undo = msgMakeChoice('되돌리기', async () => {
      undo.disabled = true;
      try {
        const response = await api('rpc/rpc_void_reminder', { method: 'POST', body: JSON.stringify({ p_id: row.id }) });
        if (!response.ok) { undo.disabled = false; return; }
      } catch { undo.disabled = false; return; }
      msgSentRows = msgSentRows.filter((item) => item.id !== row.id);
      if (msgPending && msgPending.recordId === row.id) { msgPending = null; msgRefreshQr(); } // 지금 화면의 QR 기록을 되돌렸으면 새로 기록할 수 있게 한다
      await msgLoadHistory();
      msgUpdateDupHint();
    }, 'msg-history-void');
    actions.append(undo);
  }
  card.append(head, snippet, full, actions);
  return card;
}

// 보호자 한 명의 묶음: 한 줄 요약(반려동물별 건수·보낸 건수·마지막 날짜)을 누르면 문자들이 펼쳐진다.
function msgBuildOwnerGroup(group, open) {
  const details = document.createElement('details');
  details.className = 'msg-owner-card';
  details.dataset.owner = group.key;
  details.open = open;
  const summary = document.createElement('summary');
  summary.className = 'msg-owner-summary';
  const name = document.createElement('strong');
  name.className = 'msg-owner-name';
  name.textContent = group.ownerName;
  summary.append(name);
  if (group.pets.length) {
    const pets = document.createElement('span');
    pets.className = 'msg-owner-pets';
    pets.textContent = group.pets.map((pet) => `${pet.name} ${pet.count}건`).join(' · ');
    summary.append(pets);
  }
  const stat = document.createElement('span');
  stat.className = 'msg-owner-stat';
  stat.textContent = `보낸 문자 ${group.sentCount}건${group.voidCount ? ` · 되돌림 ${group.voidCount}건` : ''} · 마지막 ${msgShortDate(MessagingCore.toKstDate(group.lastAt))}`;
  summary.append(stat);
  const body = document.createElement('div');
  body.className = 'msg-owner-rows';
  group.rows.forEach((row) => body.append(msgBuildHistoryCard(row, 'owner')));
  details.append(summary, body);
  return details;
}

function msgRenderHistory() {
  const today = getLocalDate();
  const summary = MessagingCore.summarizeHistory(msgHistoryRows, today);
  msgHistorySummary.textContent = `오늘 ${summary.todaySent}건 · 이번 달 ${summary.monthSent}건 · 지금까지 보호자 ${summary.ownerCount}명에게 보냈어요`;
  const keyword = msgHistorySearch.value.trim();
  const rows = MessagingCore.filterHistory(msgHistoryRows, {
    range: msgHistoryRangeId, status: msgHistoryStatusId, keyword, today, matches: matchesKoreanText
  });
  msgHistoryList.replaceChildren();
  msgHistoryEmpty.hidden = rows.length > 0;
  msgHistoryEmpty.textContent = msgHistoryError ? '이력을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.'
    : msgHistoryRows.length ? '조건에 맞는 알림이 없어요.' : '아직 보낸 알림이 없어요.';
  if (msgHistoryViewId === 'owner') {
    MessagingCore.groupHistoryByOwner(rows).forEach((group, index) => msgHistoryList.append(msgBuildOwnerGroup(group, index === 0 || Boolean(keyword))));
    return;
  }
  MessagingCore.groupHistoryByDate(rows).forEach((group) => {
    const heading = document.createElement('h3');
    heading.className = 'msg-history-date';
    heading.textContent = `${MessagingCore.formatDueDate(group.date, today)} · ${group.rows.length}건`;
    msgHistoryList.append(heading);
    group.rows.forEach((row) => msgHistoryList.append(msgBuildHistoryCard(row, 'date')));
  });
}

// ---- 자주 쓰는 문구 ----
function msgRenderSavedPhrases() {
  const phrases = msgStorageGet(MSG_PHRASES_KEY, [], msgIsPhraseList);
  msgSavedPhrases.replaceChildren();
  phrases.forEach((phrase, index) => {
    const wrap = document.createElement('span');
    wrap.className = 'msg-saved-item';
    wrap.append(msgMakeChoice(phrase.length > 24 ? `${phrase.slice(0, 24)}…` : phrase, () => { msgText.value = phrase; msgTextEdited = true; msgRefreshQr(); }));
    const remove = msgMakeChoice('×', () => {
      msgStorageSet(MSG_PHRASES_KEY, msgStorageGet(MSG_PHRASES_KEY, [], msgIsPhraseList).filter((_, i) => i !== index));
      msgRenderSavedPhrases();
    }, 'msg-remove');
    remove.setAttribute('aria-label', `저장한 문구 지우기: ${phrase.slice(0, 12)}`);
    wrap.append(remove);
    msgSavedPhrases.append(wrap);
  });
  msgSavedPhrases.hidden = msgType !== 'custom' || !phrases.length;
}

// ---- 말하기(브라우저 음성 인식) ----
const MsgSpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let msgRecognition = null;
function msgStopSpeak() {
  if (msgRecognition) { try { msgRecognition.stop(); } catch { /* 이미 멈춘 상태 */ } }
}
// 버튼 하나로 말하기를 켜고 끈다. 반려동물 검색(한 번 말하면 끝)과 문구(계속 받아 적기)가 함께 쓴다.
function msgListen({ button, idleLabel, continuous, onSpoken, onError }) {
  const wasThis = msgRecognition && msgRecognition.button === button;
  msgStopSpeak();
  if (wasThis) return;
  const recognition = new MsgSpeechRecognition();
  recognition.button = button;
  recognition.lang = 'ko-KR';
  recognition.continuous = continuous;
  recognition.interimResults = false;
  const reset = () => { button.textContent = idleLabel; button.setAttribute('aria-pressed', 'false'); };
  recognition.onresult = (event) => {
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      if (!event.results[i].isFinal) continue;
      const spoken = event.results[i][0].transcript.trim();
      if (spoken) onSpoken(spoken);
    }
  };
  recognition.onerror = () => onError('마이크를 쓸 수 없어요. 글자로 입력해 주세요.');
  recognition.onend = () => { if (msgRecognition === recognition) msgRecognition = null; reset(); }; // 다른 버튼이 이미 이어받았으면 건드리지 않는다
  msgRecognition = recognition;
  button.textContent = '🎤 듣는 중… (누르면 멈춤)';
  button.setAttribute('aria-pressed', 'true');
  try { recognition.start(); } catch { msgRecognition = null; reset(); }
}
function msgToggleSpeak() {
  msgListen({
    button: msgSpeak, idleLabel: '🎤 말하기', continuous: true,
    onError: (message) => { msgQrHint.textContent = message; },
    onSpoken: (spoken) => {
      const start = msgText.selectionStart ?? msgText.value.length;
      const end = msgText.selectionEnd ?? start;
      const needsSpace = start > 0 && !/\s$/.test(msgText.value.slice(0, start));
      const inserted = MessagingCore.insertToken(msgText.value, start, end, `${needsSpace ? ' ' : ''}${spoken}`);
      msgText.value = inserted.text;
      msgText.setSelectionRange(inserted.caret, inserted.caret);
      msgTextEdited = true;
      msgRefreshQr();
    }
  });
}
// 반려동물 이름을 말하면 검색칸에 넣고 추천 목록을 띄운다(고르는 것은 눌러서).
function msgTogglePetSpeak() {
  msgListen({
    button: msgPetSpeak, idleLabel: '🎤 말로 찾기', continuous: false,
    onError: (message) => { msgPetSpeakHint.textContent = message; msgPetSpeakHint.hidden = false; },
    onSpoken: (spoken) => {
      const name = spoken.replace(/[\s.,!?。]+/g, ' ').trim();
      msgPetSpeakHint.hidden = true;
      msgPetSearch.value = name;
      msgPetSearch.dispatchEvent(new Event('input', { bubbles: true })); // 직접 친 것과 같게 처리한다
      msgPetSearch.focus();
    }
  });
}

// ---------- 알림 주기 설정(알림 2단계): 며칠마다 다시 필요한지 약(상품)별로 정해 저장한다 ----------
const msgRulesPanel = document.querySelector('#msgRules');
const msgRuleProductSearch = document.querySelector('#msgRuleProductSearch');
const msgRuleProductSuggestions = document.querySelector('#msgRuleProductSuggestions');
const msgRuleProductForm = document.querySelector('#msgRuleProductForm');
const msgRuleProductName = document.querySelector('#msgRuleProductName');
const msgRuleKinds = document.querySelector('#msgRuleKinds');
const msgRuleProductAd = document.querySelector('#msgRuleProductAd');
const msgRuleProductInterval = document.querySelector('#msgRuleProductInterval');
const msgRuleProductLead = document.querySelector('#msgRuleProductLead');
const msgRuleProductSave = document.querySelector('#msgRuleProductSave');
const msgRuleProductNote = document.querySelector('#msgRuleProductNote');
const msgRuleProductList = document.querySelector('#msgRuleProductList');
const msgRuleProductEmpty = document.querySelector('#msgRuleProductEmpty');
const msgRuleLoadNote = document.querySelector('#msgRuleLoadNote');

let msgRuleRows = []; // 저장된 규칙들
let msgRuleInactive = new Set(); // 판매하지 않는 상품 번호(검색에서 뺀다)
let msgRuleSelected = null; // 아래 입력 칸에서 고른 상품
let msgRuleKind = 'rebuy';
let msgRulesRequest = 0;
const msgRuleBusy = new Set(); // 저장 중인 키(연타해도 한 번만 보낸다)

async function msgSaveRule({ groupName = null, productId = null, kind = 'rebuy', intervalDays, leadDays }) {
  try {
    const response = await api('rpc/rpc_set_reminder_rule', {
      method: 'POST',
      body: JSON.stringify({ p_group_name: groupName, p_product_id: productId, p_kind: kind, p_interval_days: intervalDays ?? null, p_lead_days: leadDays ?? null }) // 값이 없으면 null로 보낸다(빠지면 서버가 함수를 찾지 못한다)
    });
    return response.ok;
  } catch { return false; }
}

async function msgLoadRules() {
  const version = ++msgRulesRequest;
  let failed = false;
  try {
    const [rulesResponse, inactiveResponse] = await Promise.all([
      api('reminder_rules?select=id,group_name,product_id,kind,interval_days,lead_days&order=id.asc'),
      api('products?select=id&active=eq.false&limit=5000')
    ]);
    failed = !rulesResponse.ok; // 로그인이 풀렸거나 서버 오류면 "규칙 없음"처럼 보이지 않게 이전 값을 그대로 둔다
    const rules = rulesResponse.ok ? await rulesResponse.json() : null;
    const inactive = inactiveResponse.ok ? await inactiveResponse.json() : null;
    if (version !== msgRulesRequest) return; // 더 최근에 시작한 불러오기가 있으면 이 결과는 버린다
    if (rules) msgRuleRows = rules;
    if (inactive) msgRuleInactive = new Set(inactive.map((item) => item.id));
  } catch { failed = true; }
  if (version !== msgRulesRequest) return;
  msgRuleLoadNote.hidden = !failed;
  msgRenderRules();
}

function msgProductRule(productId) { return msgRuleRows.find((rule) => rule.product_id === productId) || null; }
function msgBuildRuleField(labelText, className, placeholder = '') {
  const label = document.createElement('label');
  label.className = 'msg-rule-field';
  label.append(`${labelText} `);
  const input = document.createElement('input');
  input.type = 'text';
  input.inputMode = 'numeric';
  input.autocomplete = 'off';
  input.className = className;
  input.maxLength = className === 'msg-rule-interval' ? 4 : 3;
  if (placeholder) input.placeholder = placeholder;
  label.append(input, ' 일');
  return { label, input };
}

function msgRenderRuleProductList() {
  msgRuleProductList.replaceChildren();
  const rules = msgRuleRows.filter((rule) => rule.product_id !== null);
  msgRuleProductEmpty.hidden = rules.length > 0;
  rules.forEach((rule) => {
    const product = products.find((item) => item.id === rule.product_id);
    const item = document.createElement('article');
    item.className = 'msg-rule-item';
    item.dataset.productId = rule.product_id;
    const name = document.createElement('strong');
    name.textContent = product ? product.name : '알 수 없는 상품';
    const text = document.createElement('p');
    text.className = 'msg-rule-text';
    text.textContent = MessagingCore.describeRule(rule);
    item.append(name, text);
    const actions = document.createElement('div');
    actions.className = 'msg-choices';
    const edit = msgMakeChoice('고치기', () => { if (product) { msgSelectRuleProduct(product); msgRuleProductForm.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }, 'msg-rule-edit');
    let armed = false;
    let armedAt = 0;
    const remove = msgMakeChoice('지우기', async () => {
      if (!armed) {
        armed = true;
        armedAt = Date.now();
        remove.textContent = '한 번 더 누르면 지워요';
        setTimeout(() => { armed = false; remove.textContent = '지우기'; }, 4000);
        return;
      }
      if (Date.now() - armedAt < 700) return; // 더블클릭처럼 너무 빠른 두 번째 누름은 확인으로 치지 않는다
      remove.disabled = true;
      const ok = await msgSaveRule({ productId: rule.product_id, intervalDays: null });
      if (!ok) { remove.disabled = false; msgRuleProductNote.textContent = '지우지 못했어요. 다시 눌러 주세요.'; return; }
      if (msgRuleSelected && msgRuleSelected.id === rule.product_id) { msgRuleProductForm.hidden = true; msgRuleSelected = null; }
      await msgLoadRules();
      msgRuleProductNote.textContent = '이 약은 이제 알림 대상이 아니에요.';
    }, 'msg-rule-delete');
    actions.append(edit, remove);
    item.append(actions);
    msgRuleProductList.append(item);
  });
}

function msgRenderRules() {
  msgRenderRuleProductList();
}

function msgSetRuleKind(kind) {
  msgRuleKind = kind;
  msgSetPressed(msgRuleKinds, (button) => button.dataset.kind === kind);
  msgRuleProductAd.hidden = kind !== 'rebuy';
}

function msgSelectRuleProduct(product) {
  msgRuleSelected = product;
  msgRuleProductSearch.value = product.name;
  msgRuleProductSuggestions.hidden = true;
  msgRuleProductSearch.setAttribute('aria-expanded', 'false');
  msgRuleProductName.textContent = `${product.name} · ${product.product_categories ? product.product_categories.name : '기타'}`;
  const rule = msgProductRule(product.id);
  msgSetRuleKind(rule ? rule.kind : 'rebuy');
  msgRuleProductInterval.value = rule ? String(rule.interval_days) : '';
  msgRuleProductLead.value = rule ? String(rule.lead_days) : '';
  msgRuleProductNote.textContent = '';
  msgRuleProductForm.hidden = false;
}

function msgRenderRuleSuggestions(keyword = '') {
  const matched = products.filter((product) => !msgRuleInactive.has(product.id) && matchesProduct(product, keyword));
  const shown = matched.slice(0, 8);
  msgRuleProductSuggestions.replaceChildren();
  msgRuleProductSearch.setAttribute('aria-expanded', 'true');
  if (!shown.length) {
    const empty = document.createElement('p');
    empty.className = 'suggestion-empty';
    empty.textContent = '일치하는 약·상품이 없습니다. 이름이나 초성을 다시 입력해 주세요.';
    msgRuleProductSuggestions.append(empty);
  }
  shown.forEach((product, index) => {
    const option = document.createElement('button');
    option.type = 'button';
    option.className = 'product-suggestion';
    option.id = `msg-rule-option-${index}`;
    option.setAttribute('role', 'option');
    option.textContent = `${product.name} · ${product.product_categories ? product.product_categories.name : '기타'} · ${product.code}`;
    option.addEventListener('mousedown', (event) => event.preventDefault());
    option.addEventListener('click', () => msgSelectRuleProduct(product));
    msgRuleProductSuggestions.append(option);
  });
  if (matched.length > shown.length) {
    const more = document.createElement('p');
    more.className = 'suggestion-more';
    more.textContent = `더 입력하면 줄어들어요 (${matched.length}개 중 ${shown.length}개만 보여요)`;
    msgRuleProductSuggestions.append(more);
  }
  msgRuleProductSuggestions.hidden = false;
}

async function msgSaveProductRule() {
  if (!msgRuleSelected) return;
  const key = `p:${msgRuleSelected.id}`;
  if (msgRuleBusy.has(key)) return;
  const parsed = MessagingCore.parseRuleInput({ intervalText: msgRuleProductInterval.value, leadText: msgRuleProductLead.value });
  if (!parsed.ok) { msgRuleProductNote.textContent = parsed.error; return; }
  if (parsed.intervalDays === null) { msgRuleProductNote.textContent = '며칠마다인지 넣어 주세요. 알림에서 빼려면 아래 목록의 [지우기]를 눌러 주세요.'; return; }
  msgRuleBusy.add(key);
  msgRuleProductSave.disabled = true;
  try {
    const ok = await msgSaveRule({ productId: msgRuleSelected.id, kind: msgRuleKind, intervalDays: parsed.intervalDays, leadDays: parsed.leadDays });
    msgRuleProductNote.textContent = ok ? '저장했어요 ✔' : '저장하지 못했어요. 다시 눌러 주세요.';
    if (ok) await msgLoadRules();
  } finally {
    msgRuleBusy.delete(key);
    msgRuleProductSave.disabled = false;
  }
}

function msgRulesInit() {
  MessagingCore.RULE_KINDS.forEach((kind) => {
    const button = msgMakeChoice(kind.label, () => msgSetRuleKind(kind.id), 'msg-rule-kind');
    button.dataset.kind = kind.id;
    msgRuleKinds.append(button);
  });
  msgSetRuleKind('rebuy');
  msgRuleProductSearch.addEventListener('focus', () => msgRenderRuleSuggestions(msgRuleProductSearch.value));
  msgRuleProductSearch.addEventListener('input', () => {
    if (msgRuleSelected && msgRuleProductSearch.value !== msgRuleSelected.name) { // 고른 뒤 글자를 바꾸면 이전 상품에 저장되지 않게 입력 칸을 닫는다
      msgRuleSelected = null;
      msgRuleProductForm.hidden = true;
      msgRuleProductNote.textContent = '';
    }
    msgRenderRuleSuggestions(msgRuleProductSearch.value);
  });
  msgRuleProductSearch.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { msgRuleProductSuggestions.hidden = true; msgRuleProductSearch.setAttribute('aria-expanded', 'false'); }
  });
  msgRuleProductSearch.addEventListener('blur', () => setTimeout(() => { msgRuleProductSuggestions.hidden = true; msgRuleProductSearch.setAttribute('aria-expanded', 'false'); }, 120));
  msgRuleProductForm.addEventListener('submit', (event) => { event.preventDefault(); msgSaveProductRule(); });
}

// 밖(공유 업무 등)에서 메시지 화면을 열어 반려동물·종류·날짜·시간을 채운다.
async function msgOpenWith({ petId, type, dueDate, time }) {
  document.querySelector('#messagingNav').click();
  const findLabel = () => { const entry = [...salePetDirectory].find(([, id]) => id === petId); return entry ? entry[0] : null; };
  let label = salePetDirectory.size ? findLabel() : null;
  if (!label) { await loadSalePetOptions(); label = findLabel(); } // 목록에 없으면(새로 만든 반려동물 등) 한 번 다시 읽는다
  if (!label) {
    // 끝내 못 찾으면 이전에 선택돼 있던 반려동물이 남아 엉뚱한 문자가 만들어지지 않게 비운다
    msgClearPet();
    msgPetSearch.value = '';
    msgRefreshAll();
    msgShowQrMessage('반려동물을 찾지 못했어요. 직접 골라 주세요.');
    return;
  }
  await msgSelectPet(label);
  msgType = type;
  msgTime.value = time || ''; // 시간이 없는 업무면 옛 시간이 남지 않게 비운다
  msgSetDue(dueDate || '');
  msgUpdateTypeUi();
  msgRefreshAll();
}

// ---- 화면 연결 ----
function msgInit() {
  MessagingCore.MESSAGE_TYPES.forEach((type) => {
    const button = msgMakeChoice(type.label, () => {
      msgStopSpeak();
      const previous = msgType;
      msgType = type.id;
      msgCandidate = null; // 종류를 바꾸면 후보와 연결된 기록이 아니다
      if (previous !== 'custom' && type.id === 'custom') {
        msgText.value = MessagingCore.tokenize(msgText.value, { petName: msgPetName, dueDate: msgDueDate.value, today: getLocalDate() });
        msgTextEdited = true;
      }
      msgUpdateTypeUi();
      msgRefreshAll();
    });
    button.dataset.type = type.id;
    msgTypeChoices.append(button);
  });
  MessagingCore.VACCINE_CHOICES.forEach((name) => {
    const button = msgMakeChoice(name, () => { msgVaccine = name; msgVaccineOther.hidden = true; msgSetPressed(msgVaccineChoices, (b) => b === button); msgRefreshAll(); });
    button.dataset.vaccine = name;
    msgVaccineChoices.append(button);
  });
  const other = msgMakeChoice('직접 입력', () => { msgVaccine = MSG_OTHER_VACCINE; msgVaccineOther.hidden = false; msgVaccineOther.focus(); msgSetPressed(msgVaccineChoices, (b) => b === other); msgRefreshAll(); });
  other.dataset.vaccine = MSG_OTHER_VACCINE;
  msgVaccineChoices.append(other);
  msgSetPressed(msgVaccineChoices, (b) => b.dataset.vaccine === msgVaccine);
  MessagingCore.DUE_QUICK_CHOICES.forEach((choice) => {
    msgDueQuick.append(msgMakeChoice(choice.label, () => { msgSetDue(choice.years ? MessagingCore.addYears(getLocalDate(), choice.years) : MessagingCore.addDays(getLocalDate(), choice.days)); msgRefreshAll(); }));
  });
  MessagingCore.TOKEN_LABELS.forEach((token) => {
    msgTokenButtons.append(msgMakeChoice(token, () => {
      const inserted = MessagingCore.insertToken(msgText.value, msgText.selectionStart ?? msgText.value.length, msgText.selectionEnd ?? msgText.value.length, token);
      msgText.value = inserted.text;
      msgText.focus();
      msgText.setSelectionRange(inserted.caret, inserted.caret);
      msgTextEdited = true;
      msgRefreshQr();
    }));
  });

  // 병원 정보는 미리 채워 두고(고칠 수 있음), 고친 값은 이 컴퓨터에 기억한다.
  const clinic = msgStorageGet(MSG_CLINIC_KEY, {}, msgIsObject);
  msgClinicName.value = typeof clinic.name === 'string' ? clinic.name : MessagingCore.CLINIC.name;
  msgClinicPhone.value = typeof clinic.phone === 'string' ? clinic.phone : MessagingCore.CLINIC.phone;
  msgClinicPhoneOn.checked = clinic.includePhone !== false; // 기본은 넣는다(직접 끈 경우에만 뺀다)
  msgRenderSavedPhrases();
  msgUpdateTypeUi();

  if (MsgSpeechRecognition) {
    msgSpeak.addEventListener('click', msgToggleSpeak);
    msgPetSpeak.hidden = false; // 음성 인식을 못 쓰는 브라우저에서는 버튼을 보이지 않는다
    msgPetSpeak.addEventListener('click', msgTogglePetSpeak);
  }

  msgPetSearch.addEventListener('focus', () => msgRenderSuggestions(msgPetSearch.value));
  msgPetSearch.addEventListener('input', () => {
    if (msgPetSearch.value !== msgPetLabel) { msgClearPet(); msgRefreshAll(); }
    msgRenderSuggestions(msgPetSearch.value);
  });
  msgPetSearch.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') { event.preventDefault(); if (msgPetSuggestions.hidden) msgRenderSuggestions(msgPetSearch.value); msgMoveSuggestion(1); }
    if (event.key === 'ArrowUp') { event.preventDefault(); if (msgPetSuggestions.hidden) msgRenderSuggestions(msgPetSearch.value); msgMoveSuggestion(-1); }
    if (event.key === 'Enter' && msgActiveIndex >= 0) { event.preventDefault(); msgPetSuggestions.querySelectorAll('.product-suggestion')[msgActiveIndex]?.click(); }
    if (event.key === 'Escape') msgCloseSuggestions();
  });
  msgPetSearch.addEventListener('blur', () => setTimeout(msgCloseSuggestions, 120));

  msgPhone.addEventListener('input', () => { msgPhoneEdited = true; msgRefreshQr(); });
  msgVaccineOther.addEventListener('input', msgRefreshAll);
  msgDueDate.addEventListener('input', () => { msgSetDue(msgDueDate.value); msgRefreshAll(); });
  msgTime.addEventListener('input', msgRefreshAll);
  msgText.addEventListener('input', () => { msgTextEdited = true; msgRefreshQr(); });
  [msgClinicName, msgClinicPhone].forEach((input) => input.addEventListener('input', () => {
    msgStorageSet(MSG_CLINIC_KEY, { name: msgClinicName.value.trim(), phone: msgClinicPhone.value.trim(), includePhone: msgClinicPhoneOn.checked });
    msgRefreshAll(true);
  }));
  msgClinicPhoneOn.addEventListener('change', () => {
    msgStorageSet(MSG_CLINIC_KEY, { name: msgClinicName.value.trim(), phone: msgClinicPhone.value.trim(), includePhone: msgClinicPhoneOn.checked });
    msgRefreshAll(); // 전화번호를 넣고 빼는 것은 문구가 눈에 보이게 바뀌므로 문구를 새로 만든다
  });
  msgSavePhrase.addEventListener('click', () => {
    const phrase = msgText.value.trim();
    if (!phrase) return;
    const phrases = msgStorageGet(MSG_PHRASES_KEY, [], msgIsPhraseList).filter((item) => item !== phrase);
    msgStorageSet(MSG_PHRASES_KEY, [phrase, ...phrases].slice(0, MSG_MAX_PHRASES));
    msgRenderSavedPhrases();
  });
  msgSent.addEventListener('click', async () => {
    const pending = msgPending;
    if (!pending || pending.logged) return;
    msgSent.disabled = true;
    const ok = await msgRecordSend(pending, 'sent');
    if (ok && ok !== true) pending.recordId = ok;
    if (msgPending !== pending) return; // 그 사이 QR이 바뀌었으면 지금 화면은 건드리지 않는다
    if (ok) {
      pending.logged = true;
      msgSentNote.textContent = '기록했어요 ✔ 아래 알림 이력에서 확인할 수 있어요.';
      msgUpdateDupHint();
    } else {
      msgSent.disabled = false;
      msgSentNote.textContent = '기록하지 못했어요. 다시 눌러 주세요.';
    }
  });
  msgUnsentYes.addEventListener('click', () => msgAnswerUnsent(true));
  msgUnsentNo.addEventListener('click', () => msgAnswerUnsent(false));
  msgPrefConsent.addEventListener('click', () => {
    if (msgPref && msgPref.status === 'optout') msgAskPrefConfirm('consent');
    else msgSetPref('consented');
  });
  msgPrefConfirmYes.addEventListener('click', () => {
    msgPrefConfirm.hidden = true;
    msgSetPref(msgPrefConfirmAction === 'clear' ? null : 'consented');
  });
  msgPrefConfirmNo.addEventListener('click', () => { msgPrefConfirm.hidden = true; });
  msgPrefOptout.addEventListener('click', () => msgSetPref('optout'));
  msgPrefClear.addEventListener('click', () => {
    if (msgPref && msgPref.status === 'optout') msgAskPrefConfirm('clear');
    else msgSetPref(null);
  });

  MessagingCore.HISTORY_RANGES.forEach((range) => {
    const button = msgMakeChoice(range.label, () => { msgHistoryRangeId = range.id; msgSetPressed(msgHistoryRange, (b) => b === button); msgRenderHistory(); });
    button.dataset.range = range.id;
    msgHistoryRange.append(button);
  });
  msgSetPressed(msgHistoryRange, (b) => b.dataset.range === msgHistoryRangeId);
  MessagingCore.HISTORY_STATUSES.forEach((status) => {
    const button = msgMakeChoice(status.label, () => { msgHistoryStatusId = status.id; msgSetPressed(msgHistoryStatus, (b) => b === button); msgRenderHistory(); });
    button.dataset.status = status.id;
    msgHistoryStatus.append(button);
  });
  msgSetPressed(msgHistoryStatus, (b) => b.dataset.status === msgHistoryStatusId);
  MSG_HISTORY_VIEWS.forEach((view) => {
    const button = msgMakeChoice(view.label, () => { msgHistoryViewId = view.id; msgSetPressed(msgHistoryView, (b) => b === button); msgRenderHistory(); });
    button.dataset.view = view.id;
    msgHistoryView.append(button);
  });
  msgSetPressed(msgHistoryView, (b) => b.dataset.view === msgHistoryViewId);
  msgHistorySearch.addEventListener('input', msgRenderHistory);

  document.querySelector('#messagingNav').addEventListener('click', () => {
    if (!salePetDirectory.size) loadSalePetOptions();
    msgLoadHistory();
    msgLoadPrefList();
    msgRulesPanel.hidden = currentProfile?.role !== 'admin'; // 알림 주기 설정은 관리자만 본다
    loadReminderCandidates();
    saleRulesLoaded = false; saleRulesTried = false; renderSaleDue(); // 설정 화면에서 규칙을 고칠 수 있으니 판매 화면 규칙을 바로 다시 불러온다(담아 둔 목록이 있어도 저장이 빠지지 않게)
    if (!msgRulesPanel.hidden) msgLoadRules();
  });
  msgRulesInit();
  msgRenderHistory();
  msgRefreshAll();
}
try {
  msgInit();
} catch (error) {
  // 메시지 화면에 문제가 생겨도 로그인 유지 등 앱의 나머지 기능은 계속 동작해야 한다.
  console.error('메시지 발송 화면을 준비하지 못했습니다.', error && error.message);
}

restoreSession();
