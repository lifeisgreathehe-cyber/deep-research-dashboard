/* Claude 정성분석 리포트 대시보드 설정: 화면·숫자는 상위 폴더(제미나이 대시보드)의 app.js·report.js를 그대로 쓰고,
 * 정성 분석만 이 폴더의 qual/<코드>.json(Claude가 6부 요청문에 답한 원고)에서 읽는다. 붙여넣기·API 키 없음. */
window.DR_CFG = { who: 'Claude', auto: true, ls: 'drc:', dir: 'claude/', codes: ['002350', '272110', '000660', '096770', '192650', '000120', '101160', '014830'] };
