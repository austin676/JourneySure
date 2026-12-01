import type { Geography, Zone } from '@/engine/types';
import type { RawLine, RawPlace } from './build';

/** id | name | lat | lon */
export const stops = `
pupc|PCMC Metro|18.6298|73.8030
pust|Sant Tukaram Nagar Metro|18.6210|73.8180
punp|Nashik Phata Metro|18.6075|73.8215
pukw|Kasarwadi Metro|18.5985|73.8235
pupg|Phugewadi Metro|18.5910|73.8270
pudp|Dapodi Metro|18.5810|73.8325
pubp|Bopodi Metro|18.5710|73.8360
pukd|Khadki Metro|18.5620|73.8410
purh|Range Hill Metro|18.5470|73.8410
pusj|Shivajinagar Metro|18.5325|73.8500
pudc|District Court Metro|18.5265|73.8570
pukp|Kasba Peth Metro|18.5215|73.8585
pumd|Mandai Metro|18.5125|73.8560
pusw|Swargate Metro|18.5010|73.8590
aqvz|Vanaz Metro|18.5070|73.8055
aqan|Anand Nagar Metro|18.5095|73.8135
aqic|Ideal Colony Metro|18.5090|73.8210
aqns|Nal Stop Metro|18.5085|73.8290
aqgc|Garware College Metro|18.5120|73.8385
aqdg|Deccan Gymkhana Metro|18.5155|73.8425
aqsu|Sambhaji Udyan Metro|18.5200|73.8475
aqpr|Pune Railway Station Metro|18.5275|73.8725
aqrh|Ruby Hall Clinic Metro|18.5335|73.8770
aqbg|Bund Garden Metro|18.5400|73.8850
aqyr|Yerawada Metro|18.5455|73.8880
aqkn|Kalyani Nagar Metro|18.5475|73.9020
aqrw|Ramwadi Metro|18.5560|73.9130
rpun|Pune Junction|18.5285|73.8740
rshv|Shivajinagar Station|18.5320|73.8490
rkhd|Khadki Station|18.5635|73.8400
rdap|Dapodi Station|18.5800|73.8335
rkas|Kasarwadi Station|18.6040|73.8200
rpmp|Pimpri Station|18.6235|73.8010
rchn|Chinchwad Station|18.6370|73.7905
rakr|Akurdi Station|18.6490|73.7700
rdeh|Dehu Road Station|18.6820|73.7330
rtal|Talegaon Station|18.7250|73.6790
rlon|Lonavala Station|18.7480|73.4080
bcor|Pune Station Bus Stand|18.5290|73.8728
bpmc|PMC Bhavan|18.5235|73.8530
bshj|Shivajinagar Bus Stand|18.5310|73.8505
bfcr|FC Road|18.5235|73.8410
bdec|Deccan Corner|18.5160|73.8415
bswg|Swargate Bus Stand|18.5005|73.8585
bkdw|Kothrud Depot|18.5060|73.8040
bkrv|Karve Putala|18.5020|73.8160
bnls|Nal Stop|18.5080|73.8300
bwar|Warje Malwadi|18.4830|73.8000
buni|Pune University Gate|18.5440|73.8290
baun|Aundh Parihar Chowk|18.5600|73.8080
bban|Baner Phata|18.5580|73.7930
bbal|Balewadi High Street|18.5710|73.7740
bwak|Wakad Bridge|18.5960|73.7640
bhj1|Hinjawadi Phase 1|18.5910|73.7390
bhj2|Hinjawadi Phase 2|18.5960|73.7180
bhj3|Hinjawadi Phase 3|18.5840|73.6950
bdng|Dange Chowk|18.6150|73.7650
bchg|Chinchwad Gaon|18.6270|73.7800
bnig|Nigdi Pavale Chowk|18.6570|73.7690
bakd|Akurdi Khandoba Mal|18.6480|73.7780
bpch|Pimpri Chowk|18.6290|73.8040
bnph|Nashik Phata|18.6070|73.8220
bbop|Bopodi Chowk|18.5715|73.8350
bkat|Katraj Bus Stand|18.4530|73.8580
bbvu|Bharati Vidyapeeth|18.4600|73.8555
bbal2|Balaji Nagar|18.4710|73.8575
bpdm|Padmavati|18.4820|73.8575
bgol|Golibar Maidan|18.5050|73.8720
bfat|Fatima Nagar|18.5045|73.9000
bmag|Magarpatta City|18.5150|73.9270
bhad|Hadapsar Gadital|18.5015|73.9400
bphu|Phursungi IT Park|18.4760|73.9600
bkrg|Koregaon Park|18.5365|73.8940
bkly|Kalyani Nagar Chowk|18.5460|73.9040
bvim|Viman Nagar, Phoenix|18.5610|73.9160
bkhr|Kharadi Bypass|18.5520|73.9370
beon|EON IT Park|18.5510|73.9520
bwag|Wagholi|18.5800|73.9830
bair|Pune Airport|18.5795|73.9090
byer|Yerawada|18.5490|73.8800
bmkt|Market Yard|18.4880|73.8680
bbib|Bibwewadi|18.4760|73.8640
bkon|Kondhwa|18.4690|73.8900
`;

const purple = [0, 0, 0, 0, 0, 0, 10, 9, 7, 7, 8, 10, 10, 10, 10, 10, 8, 7, 7, 7, 8, 10, 12, 0];
const aqua = [0, 0, 0, 0, 0, 0, 10, 8, 7, 7, 8, 10, 10, 10, 10, 9, 8, 7, 7, 7, 8, 10, 12, 0];
const suburban = [0, 0, 0, 0, 55, 50, 45, 35, 35, 40, 60, 75, 0, 0, 60, 55, 45, 35, 35, 40, 50, 60, 70, 0];
const trunk = [0, 0, 0, 0, 0, 18, 12, 8, 6, 6, 8, 10, 12, 12, 11, 10, 8, 6, 6, 7, 10, 14, 20, 0];
const feeder = [0, 0, 0, 0, 0, 25, 18, 13, 11, 11, 14, 16, 18, 18, 17, 15, 13, 11, 11, 13, 16, 22, 30, 0];

export const lines: RawLine[] = [
  { id: 'purple', code: 'Purple', name: 'Pune Metro, Purple line', mode: 'metro', provider: 'metroPune', stops: 'pupc pust punp pukw pupg pudp pubp pukd purh pusj pudc pukp pumd pusw', speed: 34, dwell: 0.5, headways: purple, vehicle: 'PN-P', platforms: ['1', '2'], lowLying: 0, delay: [0.4, 0.7] },
  { id: 'aqua', code: 'Aqua', name: 'Pune Metro, Aqua line', mode: 'metro', provider: 'metroPune', stops: 'aqvz aqan aqic aqns aqgc aqdg aqsu pudc aqpr aqrh aqbg aqyr aqkn aqrw', speed: 34, dwell: 0.6, headways: aqua, vehicle: 'PN-A', platforms: ['1', '2'], lowLying: 0, delay: [0.4, 0.7] },
  { id: 'sub', code: 'Lonavala', name: 'Suburban rail, Pune to Lonavala', mode: 'rail', provider: 'suburban', stops: 'rpun rshv rkhd rdap rkas rpmp rchn rakr rdeh rtal rlon', speed: 44, dwell: 0.8, headways: suburban, vehicle: 'CR-99', platforms: ['2', '5'], lowLying: 0.2, delay: [4.2, 4.2] },
  { id: 'p100', code: 'PMPML 100', name: 'PMC Bhavan to Hinjawadi Phase 3', mode: 'bus', provider: 'pmpml', stops: 'bpmc bshj buni baun bban bbal bwak bhj1 bhj2 bhj3', speed: 20, dwell: 0.8, headways: trunk, vehicle: 'MH12-', platforms: ['Outbound', 'Inbound'], lowLying: 0.4, delay: [4.4, 4.2] },
  { id: 'p42', code: 'PMPML 42', name: 'Katraj to Nigdi, BRT', mode: 'bus', provider: 'pmpml', stops: 'bkat bbvu bbal2 bpdm bswg bpmc bshj bbop bnph bpch bakd bnig', speed: 23, dwell: 0.7, headways: trunk, vehicle: 'MH14-', platforms: ['North', 'South'], lowLying: 0.3, delay: [3.4, 3.3] },
  { id: 'p159', code: 'PMPML 159', name: 'Kothrud Depot to Wagholi', mode: 'bus', provider: 'pmpml', stops: 'bkdw bkrv bnls bdec bpmc bcor byer bkly bvim bkhr bwag', speed: 18, dwell: 0.8, headways: trunk, vehicle: 'MH12-', platforms: ['East', 'West'], lowLying: 0.5, delay: [4.6, 4.3] },
  { id: 'p167', code: 'PMPML 167', name: 'Warje to Hadapsar', mode: 'bus', provider: 'pmpml', stops: 'bwar bkrv bnls bdec bswg bgol bfat bmag bhad bphu', speed: 18, dwell: 0.8, headways: trunk, vehicle: 'MH12-', platforms: ['East', 'West'], lowLying: 0.5, delay: [4.5, 4.2] },
  { id: 'p149', code: 'PMPML 149', name: 'Pune Station to EON IT Park', mode: 'bus', provider: 'pmpml', stops: 'bshj bpmc bcor bkrg bkly bvim bkhr beon', speed: 19, dwell: 0.8, headways: feeder, vehicle: 'MH12-', platforms: ['East', 'West'], lowLying: 0.4, delay: [4.1, 4.0] },
  { id: 'p208', code: 'PMPML 208', name: 'Nigdi to Hinjawadi Phase 3', mode: 'bus', provider: 'pmpml', stops: 'bnig bakd bchg bdng bwak bhj1 bhj2 bhj3', speed: 20, dwell: 0.8, headways: feeder, vehicle: 'MH14-', platforms: ['West', 'East'], lowLying: 0.3, delay: [4.0, 3.8] },
  { id: 'p94', code: 'PMPML 94', name: 'Kothrud Depot to Aundh via FC Road', mode: 'bus', provider: 'pmpml', stops: 'bkdw bkrv bnls bdec bfcr buni baun bbop', speed: 17, dwell: 0.8, headways: feeder, vehicle: 'MH12-', platforms: ['North', 'South'], lowLying: 0.3, delay: [4.2, 3.9] },
  { id: 'p155', code: 'PMPML 155', name: 'Katraj to Pune Airport', mode: 'bus', provider: 'pmpml', stops: 'bkat bkon bbib bmkt bswg bgol bcor byer bkly bvim bair', speed: 19, dwell: 0.8, headways: feeder, vehicle: 'MH12-', platforms: ['North', 'South'], lowLying: 0.4, delay: [4.6, 4.4] },
];

export const places: RawPlace[] = [
  ['punestation', 'Pune Junction', 'Central Pune', 18.5287, 73.8735, 'pune station, railway station'],
  ['shivajinagar', 'Shivajinagar', 'Central Pune', 18.5315, 73.8500, 'shivaji nagar, court'],
  ['swargate', 'Swargate', 'Central Pune', 18.5008, 73.8588, 'swar gate, st stand'],
  ['deccan', 'Deccan Gymkhana', 'Central Pune', 18.5165, 73.8415, 'deccan, jm road, goodluck chowk'],
  ['fcroad', 'FC Road, Fergusson College', 'Central Pune', 18.5235, 73.8400, 'fergusson, fc road'],
  ['shaniwar', 'Shaniwar Wada', 'Peth area', 18.5195, 73.8553, 'kasba peth, laxmi road'],
  ['mandai', 'Mandai, Tulshibaug', 'Peth area', 18.5128, 73.8560, 'tulsi baug, dagdusheth'],
  ['camp', 'MG Road, Camp', 'Cantonment', 18.5165, 73.8790, 'camp, east street, mg road'],
  ['koregaon', 'Koregaon Park', 'East Pune', 18.5362, 73.8935, 'kp, osho, north main road'],
  ['kalyani', 'Kalyani Nagar', 'East Pune', 18.5475, 73.9030, 'cerebrum it park'],
  ['viman', 'Viman Nagar, Phoenix', 'East Pune', 18.5620, 73.9165, 'phoenix marketcity, viman nagar, symbiosis'],
  ['airport', 'Pune Airport', 'Lohegaon', 18.5793, 73.9090, 'pnq, lohegaon'],
  ['yerawada', 'Yerawada, Commerzone', 'East Pune', 18.5550, 73.8850, 'commerzone, yerwada'],
  ['kharadi', 'Kharadi, EON IT Park', 'East Pune', 18.5515, 73.9510, 'eon, world trade center pune, kharadi'],
  ['wagholi', 'Wagholi', 'East Pune', 18.5800, 73.9820, 'wagholi bazar'],
  ['magarpatta', 'Magarpatta City', 'Hadapsar', 18.5155, 73.9275, 'cybercity, seasons mall'],
  ['hadapsar', 'Hadapsar', 'South-east Pune', 18.5020, 73.9385, 'gadital, amanora'],
  ['phursungi', 'Phursungi, SP Infocity', 'South-east Pune', 18.4770, 73.9590, 'sp infocity'],
  ['fatima', 'Fatima Nagar', 'South-east Pune', 18.5040, 73.9005, 'wanowrie, wanawadi'],
  ['nibm', 'NIBM Road', 'Kondhwa', 18.4770, 73.8990, 'nibm, kondhwa'],
  ['bibwewadi', 'Bibwewadi', 'South Pune', 18.4765, 73.8640, 'bibvewadi'],
  ['marketyard', 'Market Yard', 'South Pune', 18.4880, 73.8675, 'gultekdi'],
  ['katraj', 'Katraj', 'South Pune', 18.4535, 73.8575, 'katraj zoo, katraj chowk'],
  ['bvp', 'Bharati Vidyapeeth', 'Dhankawadi', 18.4595, 73.8550, 'bvp, dhankawadi'],
  ['sinhgad', 'Sinhgad Road, Rajaram Bridge', 'South-west Pune', 18.4880, 73.8300, 'sinhagad road, anand nagar'],
  ['warje', 'Warje', 'South-west Pune', 18.4835, 73.8010, 'warje malwadi'],
  ['kothrud', 'Kothrud', 'West Pune', 18.5045, 73.8120, 'karve putala, kothrud depot, mit'],
  ['vanaz', 'Vanaz Corner', 'West Pune', 18.5073, 73.8060, 'paud road'],
  ['nalstop', 'Nal Stop', 'Erandwane', 18.5083, 73.8295, 'karve road, erandwane'],
  ['bavdhan', 'Bavdhan', 'West Pune', 18.5160, 73.7800, 'chandani chowk'],
  ['university', 'Savitribai Phule Pune University', 'Ganeshkhind', 18.5520, 73.8250, 'pune university, sppu, ganeshkhind'],
  ['aundh', 'Aundh', 'North-west Pune', 18.5590, 73.8080, 'parihar chowk, dp road'],
  ['baner', 'Baner', 'North-west Pune', 18.5600, 73.7870, 'baner road'],
  ['balewadi', 'Balewadi High Street', 'North-west Pune', 18.5705, 73.7740, 'balewadi stadium'],
  ['pashan', 'Pashan', 'North-west Pune', 18.5400, 73.7920, 'ncl, iiser'],
  ['wakad', 'Wakad', 'PCMC', 18.5980, 73.7650, 'wakad bridge, phoenix millennium'],
  ['hinjawadi', 'Hinjawadi Phase 1', 'Rajiv Gandhi Infotech Park', 18.5912, 73.7389, 'hinjewadi, infosys phase 1, wipro circle'],
  ['hinjawadi3', 'Hinjawadi Phase 3', 'Rajiv Gandhi Infotech Park', 18.5845, 73.6960, 'megapolis, tcs phase 3'],
  ['pimpri', 'Pimpri', 'PCMC', 18.6285, 73.8035, 'pcmc, pimpri chowk'],
  ['chinchwad', 'Chinchwad', 'PCMC', 18.6330, 73.7900, 'elpro city square'],
  ['akurdi', 'Akurdi', 'PCMC', 18.6490, 73.7760, 'dy patil akurdi'],
  ['nigdi', 'Nigdi', 'PCMC', 18.6565, 73.7695, 'pradhikaran, bhakti shakti'],
  ['bhosari', 'Nashik Phata, Bhosari', 'PCMC', 18.6080, 73.8235, 'bhosari, kasarwadi'],
  ['khadki', 'Khadki', 'North Pune', 18.5630, 73.8415, 'kirkee, khadki bazaar'],
  ['talegaon', 'Talegaon', 'Maval', 18.7245, 73.6800, 'talegaon dabhade'],
  ['lonavala', 'Lonavala', 'Maval', 18.7485, 73.4085, 'lonavla, khandala'],
];

export const zones: Zone[] = [
  { id: 'core', name: 'Pune core', lat: 18.518, lon: 73.856, wait: 4 },
  { id: 'kothrud', name: 'Kothrud', lat: 18.503, lon: 73.812, wait: 5 },
  { id: 'aundh', name: 'Aundh-Baner', lat: 18.556, lon: 73.803, wait: 5 },
  { id: 'hinjawadi', name: 'Hinjawadi', lat: 18.59, lon: 73.73, wait: 8 },
  { id: 'pcmc', name: 'PCMC', lat: 18.63, lon: 73.8, wait: 6 },
  { id: 'east', name: 'Viman Nagar-Kharadi', lat: 18.555, lon: 73.925, wait: 5 },
  { id: 'hadapsar', name: 'Hadapsar', lat: 18.505, lon: 73.93, wait: 6 },
  { id: 'katraj', name: 'Katraj', lat: 18.465, lon: 73.862, wait: 6 },
  { id: 'maval', name: 'Maval', lat: 18.73, lon: 73.55, wait: 12 },
];

export const geo: Geography = {
  land: [],
  rivers: [
    [[18.607, 73.70], [18.612, 73.73], [18.606, 73.752], [18.588, 73.768], [18.585, 73.785], [18.573, 73.797], [18.567, 73.812], [18.574, 73.825], [18.572, 73.842], [18.561, 73.853], [18.545, 73.859], [18.534, 73.862], [18.539, 73.872], [18.543, 73.884], [18.5415, 73.895], [18.546, 73.908], [18.541, 73.922], [18.537, 73.945], [18.529, 73.965], [18.532, 73.99]],
    [[18.443, 73.772], [18.458, 73.789], [18.474, 73.806], [18.485, 73.823], [18.499, 73.835], [18.508, 73.842], [18.5155, 73.8465], [18.523, 73.8535], [18.53, 73.857], [18.534, 73.862]],
    [[18.672, 73.735], [18.655, 73.752], [18.641, 73.772], [18.628, 73.79], [18.612, 73.803], [18.596, 73.814], [18.583, 73.825], [18.574, 73.825]],
  ],
  roads: [
    { name: 'Mumbai-Bengaluru Highway', path: [[18.655, 73.742], [18.62, 73.752], [18.598, 73.762], [18.573, 73.77], [18.545, 73.778], [18.515, 73.779], [18.49, 73.795], [18.467, 73.82], [18.455, 73.85], [18.435, 73.86]] },
    { name: 'Old Mumbai Highway', path: [[18.67, 73.755], [18.649, 73.776], [18.629, 73.803], [18.607, 73.822], [18.573, 73.8355], [18.548, 73.843], [18.531, 73.851]] },
    { name: 'Nagar Road', path: [[18.532, 73.875], [18.549, 73.883], [18.556, 73.908], [18.56, 73.932], [18.58, 73.983]] },
    { name: 'Solapur Road', path: [[18.507, 73.878], [18.504, 73.902], [18.5015, 73.94], [18.493, 73.985]] },
    { name: 'Satara Road', path: [[18.501, 73.858], [18.48, 73.857], [18.453, 73.857]] },
    { name: 'Karve Road', path: [[18.515, 73.841], [18.508, 73.83], [18.502, 73.816], [18.487, 73.802]] },
    { name: 'Baner Road', path: [[18.544, 73.829], [18.557, 73.797], [18.565, 73.778]] },
    { name: 'Sinhgad Road', path: [[18.499, 73.852], [18.49, 73.833], [18.468, 73.812], [18.447, 73.783]] },
  ],
  labels: [
    { text: 'MULA', at: [18.597, 73.782] },
    { text: 'MUTHA', at: [18.478, 73.818] },
    { text: 'PAVANA', at: [18.652, 73.744] },
    { text: 'MULA-MUTHA', at: [18.55, 73.948] },
  ],
};
