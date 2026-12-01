import type { Geography, Zone } from '@/engine/types';
import type { RawLine, RawPlace } from './build';

/** id | name | lat | lon */
export const stops = `
ccg|Churchgate|18.9352|72.8272
mrl|Marine Lines|18.9457|72.8237
cyr|Charni Road|18.9518|72.8190
gtr|Grant Road|18.9633|72.8160
mmc|Mumbai Central|18.9690|72.8193
mx|Mahalaxmi|18.9825|72.8242
pl|Lower Parel|18.9954|72.8301
pbd|Prabhadevi|19.0076|72.8360
ddw|Dadar (Western)|19.0190|72.8430
mru|Matunga Road|19.0280|72.8468
mm|Mahim Junction|19.0405|72.8468
ba|Bandra|19.0544|72.8406
khr|Khar Road|19.0695|72.8402
stc|Santacruz|19.0817|72.8415
vlp|Vile Parle|19.0995|72.8440
adh|Andheri|19.1197|72.8464
jos|Jogeshwari|19.1360|72.8489
gmn|Goregaon|19.1647|72.8493
mdd|Malad|19.1870|72.8489
kile|Kandivali|19.2042|72.8515
bvi|Borivali|19.2290|72.8573
byr|Bhayandar|19.3110|72.8520
bsr|Vasai Road|19.3830|72.8320
vr|Virar|19.4550|72.8110
csmt|CSMT|18.9402|72.8356
msd|Masjid|18.9520|72.8382
snrd|Sandhurst Road|18.9610|72.8397
by|Byculla|18.9767|72.8330
chg|Chinchpokli|18.9870|72.8330
crd|Currey Road|18.9943|72.8330
pr|Parel|19.0095|72.8376
ddc|Dadar (Central)|19.0196|72.8443
mtn|Matunga|19.0274|72.8502
sion|Sion|19.0465|72.8640
cla|Kurla|19.0654|72.8797
vvh|Vidyavihar|19.0790|72.8972
gc|Ghatkopar|19.0858|72.9083
vk|Vikhroli|19.1113|72.9280
kjrd|Kanjurmarg|19.1292|72.9285
bnd|Bhandup|19.1427|72.9378
nhu|Nahur|19.1570|72.9460
mlnd|Mulund|19.1720|72.9563
tna|Thane|19.1864|72.9759
di|Dombivli|19.2184|73.0867
kyn|Kalyan|19.2352|73.1305
dkrd|Dockyard Road|18.9665|72.8440
rrd|Reay Road|18.9773|72.8443
ctgn|Cotton Green|18.9866|72.8433
sve|Sewri|18.9990|72.8547
vdlr|Wadala Road|19.0162|72.8590
kce|King's Circle|19.0318|72.8578
gtbn|GTB Nagar|19.0379|72.8646
chf|Chunabhatti|19.0516|72.8690
tknr|Tilak Nagar|19.0660|72.8898
cmbr|Chembur|19.0626|72.9010
gv|Govandi|19.0553|72.9150
mnkd|Mankhurd|19.0483|72.9320
vshi|Vashi|19.0633|72.9988
snpd|Sanpada|19.0656|73.0093
jnj|Juinagar|19.0560|73.0180
neu|Nerul|19.0335|73.0182
bepr|CBD Belapur|19.0190|73.0390
khag|Kharghar|19.0265|73.0595
pnvl|Panvel|18.9906|73.1205
m1ver|Versova Metro|19.1306|72.8214
m1dnn|D N Nagar Metro|19.1280|72.8300
m1azn|Azad Nagar Metro|19.1265|72.8380
m1and|Andheri Metro|19.1210|72.8487
m1weh|Western Express Highway Metro|19.1162|72.8560
m1chk|Chakala Metro|19.1123|72.8680
m1air|Airport Road Metro|19.1098|72.8747
m1mar|Marol Naka Metro|19.1081|72.8797
m1sak|Saki Naka Metro|19.1034|72.8881
m1asa|Asalpha Metro|19.0960|72.8953
m1jag|Jagruti Nagar Metro|19.0929|72.9022
m1gkp|Ghatkopar Metro|19.0866|72.9080
m2dah|Dahisar East Metro|19.2500|72.8660
m2anp|Anand Nagar Metro|19.2575|72.8640
m2kan|Kandarpada Metro|19.2560|72.8520
m2man|Mandapeshwar Metro|19.2460|72.8470
m2eks|Eksar Metro|19.2370|72.8430
m2bor|Borivali West Metro|19.2320|72.8410
m2kdw|Kandivali West Metro|19.2150|72.8370
m2dhk|Dahanukarwadi Metro|19.2070|72.8350
m2val|Valnai Metro|19.1960|72.8340
m2mal|Malad West Metro|19.1840|72.8350
m2gor|Goregaon West Metro|19.1620|72.8370
m2osh|Oshiwara Metro|19.1490|72.8330
m2los|Lower Oshiwara Metro|19.1400|72.8320
m2adw|Andheri West Metro|19.1295|72.8310
m7ova|Ovaripada Metro|19.2440|72.8650
m7ras|Rashtriya Udyan Metro|19.2340|72.8640
m7dev|Devipada Metro|19.2240|72.8640
m7mag|Magathane Metro|19.2160|72.8660
m7poi|Poisar Metro|19.2060|72.8640
m7aku|Akurli Metro|19.1980|72.8610
m7kur|Kurar Metro|19.1880|72.8590
m7din|Dindoshi Metro|19.1790|72.8590
m7aar|Aarey Metro|19.1680|72.8590
m7gor|Goregaon East Metro|19.1530|72.8570
m7jog|Jogeshwari East Metro|19.1400|72.8560
m7gun|Gundavali Metro|19.1190|72.8560
m3aar|Aarey JVLR Metro|19.1395|72.8800
m3see|SEEPZ Metro|19.1270|72.8750
m3mar|Marol Naka Metro (Aqua)|19.1085|72.8790
m3t2|CSMIA T2 Metro|19.0985|72.8745
m3stc|Santacruz Metro|19.0815|72.8490
m3bkc|BKC Metro|19.0660|72.8530
m3shi|Shitaladevi Metro|19.0370|72.8425
m3dad|Dadar Metro|19.0205|72.8400
m3wor|Worli Metro|19.0060|72.8180
m3mhx|Mahalaxmi Metro|18.9830|72.8225
m3mmc|Mumbai Central Metro|18.9700|72.8205
m3cst|CSMT Metro|18.9410|72.8340
m3ccg|Churchgate Metro|18.9340|72.8260
m3cuf|Cuffe Parade Metro|18.9140|72.8180
bcol|Colaba Depot|18.9070|72.8120
breg|Regal Circle|18.9235|72.8318
bflo|Flora Fountain|18.9320|72.8315
bmum|Mumbadevi|18.9510|72.8300
bjjh|JJ Hospital|18.9620|72.8345
bbyc|Byculla Market|18.9760|72.8322
blal|Lalbaug|18.9905|72.8375
bprl|Parel TT|19.0080|72.8415
bddr|Dadar TT|19.0180|72.8480
bkng|King's Circle Bus Stop|19.0300|72.8570
bsio|Sion Circle|19.0430|72.8630
bmah|Mahim Causeway|19.0440|72.8390
bshv|Shivaji Park|19.0270|72.8380
bsid|Siddhivinayak|19.0170|72.8302
bwor|Worli Naka|19.0005|72.8165
bhaj|Haji Ali|18.9800|72.8110
bped|Peddar Road|18.9700|72.8080
bopr|Opera House|18.9560|72.8160
bbst|Bandra Station West|19.0545|72.8390
bbse|Bandra Station East|19.0560|72.8425
bkal|Kalanagar|19.0585|72.8480
bbkc|BKC Diamond Bourse|19.0660|72.8640
bkur|Kurla Station West|19.0660|72.8780
bkhr|Khar Danda Road|19.0700|72.8340
bjuh|Juhu Beach|19.0985|72.8270
bsan|Santacruz Depot|19.0830|72.8385
bvil|Vile Parle West|19.1000|72.8405
badw|Andheri Station West|19.1195|72.8445
bade|Andheri Station East|19.1190|72.8490
bmid|MIDC Andheri|19.1170|72.8700
bsak|Saki Naka Junction|19.1040|72.8860
bkam|Kamani|19.0820|72.8850
bpow|Powai IIT Gate|19.1255|72.9155
bhir|Hiranandani Powai|19.1180|72.9080
bjvl|JVLR Junction|19.1380|72.8620
bkan|Kanjurmarg Station East|19.1295|72.9295
bche|Chembur Naka|19.0610|72.8990
bama|Amar Mahal|19.0720|72.9010
bgha|Ghatkopar Depot|19.0850|72.9100
bvik|Vikhroli Depot|19.1080|72.9250
bmul|Mulund Check Naka|19.1800|72.9600
bthn|Thane Station East|19.1870|72.9775
bmnk|Mankhurd Junction|19.0500|72.9310
bvas|Vashi Plaza|19.0660|72.9970
bgor|Goregaon Station West|19.1645|72.8475
bmlw|Malad Station West|19.1868|72.8470
bmsp|Mindspace Malad|19.1800|72.8340
`;

const local = [0, 0, 0, 0, 12, 8, 6, 5, 4, 4, 5, 6, 7, 7, 7, 6, 5, 4, 4, 4, 5, 7, 9, 12];
const fast = [0, 0, 0, 0, 20, 12, 9, 6, 5, 5, 7, 9, 10, 10, 10, 9, 7, 5, 5, 5, 7, 10, 14, 20];
const harbour = [0, 0, 0, 0, 18, 12, 9, 7, 6, 6, 8, 9, 10, 10, 10, 9, 8, 6, 6, 6, 8, 10, 14, 20];
const metro = [0, 0, 0, 0, 0, 10, 8, 5, 4, 4, 5, 7, 8, 8, 8, 7, 5, 4, 4, 4, 5, 7, 9, 0];
const metroLow = [0, 0, 0, 0, 0, 12, 10, 7, 6, 6, 8, 9, 10, 10, 10, 9, 7, 6, 6, 6, 8, 9, 11, 0];
const bus = [0, 0, 0, 0, 0, 20, 14, 10, 8, 8, 10, 12, 14, 14, 13, 12, 10, 8, 8, 8, 10, 14, 18, 25];

export const lines: RawLine[] = [
  { id: 'wr-sc', code: 'WR Slow', name: 'Western line, slow', mode: 'rail', provider: 'suburban', stops: 'ccg mrl cyr gtr mmc mx pl pbd ddw mru mm ba khr stc', speed: 36, dwell: 0.5, headways: local, vehicle: 'WR-9', platforms: ['1', '2'], lowLying: 0.45, delay: [1.7, 1.9] },
  { id: 'wr-sn', code: 'WR Slow N', name: 'Western line, suburban slow', mode: 'rail', provider: 'suburban', stops: 'ddw mru mm ba khr stc vlp adh jos gmn mdd kile bvi', speed: 37, dwell: 0.5, headways: local, vehicle: 'WR-6', platforms: ['1', '2'], lowLying: 0.4, delay: [1.9, 2.1] },
  { id: 'wr-f', code: 'WR Fast', name: 'Western line, fast', mode: 'rail', provider: 'suburban', stops: 'ccg mmc ddw ba adh bvi byr bsr vr', track: 'ccg mrl cyr gtr mmc mx pl pbd ddw mru mm ba khr stc vlp adh jos gmn mdd kile bvi byr bsr vr', speed: 50, dwell: 0.6, headways: fast, vehicle: 'WR-2', platforms: ['3', '4'], lowLying: 0.4, delay: [2.3, 2.6] },
  { id: 'cr-sc', code: 'CR Slow', name: 'Central line, slow', mode: 'rail', provider: 'suburban', stops: 'csmt msd snrd by chg crd pr ddc mtn sion cla vvh gc', speed: 35, dwell: 0.5, headways: local, vehicle: 'CR-5', platforms: ['1', '2'], lowLying: 0.8, delay: [2.1, 2.3] },
  { id: 'cr-sn', code: 'CR Slow N', name: 'Central line, suburban slow', mode: 'rail', provider: 'suburban', stops: 'cla vvh gc vk kjrd bnd nhu mlnd tna', speed: 37, dwell: 0.5, headways: local, vehicle: 'CR-7', platforms: ['1', '2'], lowLying: 0.6, delay: [2.0, 2.2] },
  { id: 'cr-f', code: 'CR Fast', name: 'Central line, fast', mode: 'rail', provider: 'suburban', stops: 'csmt by ddc cla gc mlnd tna di kyn', track: 'csmt msd snrd by chg crd pr ddc mtn sion cla vvh gc vk kjrd bnd nhu mlnd tna di kyn', speed: 50, dwell: 0.6, headways: fast, vehicle: 'CR-1', platforms: ['5', '6'], lowLying: 0.75, delay: [2.8, 3.0] },
  { id: 'hr-s', code: 'HR Main', name: 'Harbour line, CSMT to Govandi', mode: 'rail', provider: 'suburban', stops: 'csmt msd snrd dkrd rrd ctgn sve vdlr gtbn chf cla tknr cmbr gv', speed: 33, dwell: 0.5, headways: harbour, vehicle: 'HR-9', platforms: ['1', '2'], lowLying: 0.85, delay: [2.3, 2.4] },
  { id: 'hr-n', code: 'HR Panvel', name: 'Harbour line, Kurla to Panvel', mode: 'rail', provider: 'suburban', stops: 'cla tknr cmbr gv mnkd vshi snpd jnj neu bepr khag pnvl', speed: 42, dwell: 0.5, headways: harbour, vehicle: 'HR-8', platforms: ['7', '8'], lowLying: 0.6, delay: [2.1, 2.2] },
  { id: 'hr-w', code: 'HR Andheri', name: 'Harbour line, CSMT to Andheri', mode: 'rail', provider: 'suburban', stops: 'csmt msd snrd dkrd rrd ctgn sve vdlr kce mm ba stc vlp adh', track: 'csmt msd snrd dkrd rrd ctgn sve vdlr kce mm ba khr stc vlp adh', speed: 33, dwell: 0.5, headways: harbour.map((h) => (h ? h + 6 : 0)), vehicle: 'HR-3', platforms: ['1', '6'], lowLying: 0.7, delay: [2.5, 2.5] },
  { id: 'm1', code: 'M1', name: 'Metro Line 1, Blue', mode: 'metro', provider: 'metroMumbai', stops: 'm1ver m1dnn m1azn m1and m1weh m1chk m1air m1mar m1sak m1asa m1jag m1gkp', speed: 33, dwell: 0.5, headways: metro, vehicle: 'M1-', platforms: ['1', '2'], lowLying: 0, delay: [0.4, 0.6] },
  { id: 'm2a', code: 'M2A', name: 'Metro Line 2A, Yellow', mode: 'metro', provider: 'metroMumbai', stops: 'm2dah m2anp m2kan m2man m2eks m2bor m2kdw m2dhk m2val m2mal m2gor m2osh m2los m2adw', speed: 34, dwell: 0.5, headways: metroLow, vehicle: 'M2-', platforms: ['1', '2'], lowLying: 0, delay: [0.5, 0.7] },
  { id: 'm7', code: 'M7', name: 'Metro Line 7, Red', mode: 'metro', provider: 'metroMumbai', stops: 'm2dah m7ova m7ras m7dev m7mag m7poi m7aku m7kur m7din m7aar m7gor m7jog m7gun', speed: 34, dwell: 0.5, headways: metroLow, vehicle: 'M7-', platforms: ['1', '2'], lowLying: 0, delay: [0.5, 0.7] },
  { id: 'm3', code: 'M3', name: 'Metro Line 3, Aqua', mode: 'metro', provider: 'metroMumbai', stops: 'm3aar m3see m3mar m3t2 m3stc m3bkc m3shi m3dad m3wor m3mhx m3mmc m3cst m3ccg m3cuf', speed: 36, dwell: 1.1, headways: metroLow, vehicle: 'M3-', platforms: ['1', '2'], lowLying: 0.1, delay: [0.5, 0.8] },
  { id: 'b1', code: 'BEST 1', name: 'Colaba Depot to Bandra via Dadar', mode: 'bus', provider: 'best', stops: 'bcol breg bflo bmum bjjh bbyc blal bprl bddr bshv bmah bbst', speed: 19, dwell: 0.9, headways: bus, vehicle: 'MH01-', platforms: ['North', 'South'], lowLying: 0.7, delay: [3.1, 3.2] },
  { id: 'b83', code: 'BEST 83', name: 'Colaba Depot to Santacruz via Haji Ali', mode: 'bus', provider: 'best', stops: 'bcol breg bflo bopr bped bhaj bwor bsid bshv bmah bbst bkhr bsan', speed: 21, dwell: 0.8, headways: bus, vehicle: 'MH01-', platforms: ['North', 'South'], lowLying: 0.6, delay: [3.3, 3.4] },
  { id: 'b66', code: 'BEST 66', name: 'Flora Fountain to Kurla', mode: 'bus', provider: 'best', stops: 'bflo bmum bjjh bbyc blal bprl bddr bkng bsio bkur', speed: 18, dwell: 0.9, headways: bus, vehicle: 'MH01-', platforms: ['North', 'South'], lowLying: 0.9, delay: [3.5, 3.5] },
  { id: 'b310', code: 'BEST 310', name: 'Bandra to Chembur via BKC', mode: 'bus', provider: 'best', stops: 'bbst bbse bkal bbkc bkur bkam bama bche', speed: 18, dwell: 0.9, headways: bus, vehicle: 'MH03-', platforms: ['East', 'West'], lowLying: 0.7, delay: [3.2, 3.2] },
  { id: 'b332', code: 'BEST 332', name: 'Juhu to Vikhroli via Saki Naka', mode: 'bus', provider: 'best', stops: 'bjuh bvil badw bade bmid bsak bkam bama bgha bvik', speed: 17, dwell: 0.9, headways: bus, vehicle: 'MH02-', platforms: ['East', 'West'], lowLying: 0.6, delay: [3.8, 3.6] },
  { id: 'b496', code: 'BEST 496', name: 'Mindspace to Kanjurmarg via JVLR', mode: 'bus', provider: 'best', stops: 'bmsp bmlw bgor bjvl bade bmid bhir bpow bkan', speed: 19, dwell: 0.9, headways: bus, vehicle: 'MH02-', platforms: ['East', 'West'], lowLying: 0.4, delay: [3.7, 3.6] },
  { id: 'b521', code: 'BEST 521', name: 'Vashi to Thane via Vikhroli', mode: 'bus', provider: 'best', stops: 'bvas bmnk bche bama bgha bvik bkan bmul bthn', speed: 23, dwell: 0.8, headways: bus.map((h) => (h ? h + 4 : 0)), vehicle: 'MH03-', platforms: ['North', 'South'], lowLying: 0.5, delay: [3.4, 3.5] },
];

export const places: RawPlace[] = [
  ['bandra', 'Bandra', 'Western suburbs', 19.055, 72.8398, 'bandra west, bandra station, bandstand, bandara'],
  ['churchgate', 'Churchgate', 'South Mumbai', 18.9347, 72.8265, 'church gate, oval maidan, eros'],
  ['csmt', 'CSMT', 'Fort, South Mumbai', 18.9402, 72.835, 'vt, victoria terminus, cst, chhatrapati shivaji terminus'],
  ['nariman', 'Nariman Point', 'South Mumbai', 18.9256, 72.8242, 'mantralaya, express towers'],
  ['colaba', 'Colaba Causeway', 'South Mumbai', 18.917, 72.827, 'gateway of india, regal'],
  ['cuffe', 'Cuffe Parade', 'South Mumbai', 18.9135, 72.819, 'wtc, world trade centre'],
  ['fort', 'Fort, Flora Fountain', 'South Mumbai', 18.9323, 72.832, 'hutatma chowk, kala ghoda'],
  ['marinedrive', 'Marine Drive', 'South Mumbai', 18.944, 72.8235, 'queens necklace, marine lines'],
  ['crawford', 'Crawford Market', 'South Mumbai', 18.9475, 72.8345, 'phule mandai, masjid bunder'],
  ['byculla', 'Byculla Zoo', 'Central Mumbai', 18.979, 72.835, 'rani baug, byculla'],
  ['mumbaicentral', 'Mumbai Central', 'Central Mumbai', 18.9695, 72.8205, 'bombay central, bct'],
  ['hajiali', 'Haji Ali', 'Central Mumbai', 18.9795, 72.812, 'heera panna, mahalaxmi temple'],
  ['worli', 'Worli Sea Face', 'Central Mumbai', 19.009, 72.8165, 'worli, nsci'],
  ['lowerparel', 'Lower Parel', 'Central Mumbai', 18.996, 72.827, 'phoenix mills, kamala mills, one international center'],
  ['parel', 'KEM Hospital, Parel', 'Central Mumbai', 19.0025, 72.842, 'kem, parel, tata memorial'],
  ['prabhadevi', 'Siddhivinayak Temple', 'Prabhadevi', 19.0169, 72.8304, 'elphinstone, prabhadevi'],
  ['dadar', 'Dadar', 'Central Mumbai', 19.0185, 72.8425, 'dadar station, dadar tt, plaza'],
  ['shivajipark', 'Shivaji Park', 'Dadar West', 19.0268, 72.8385, 'shivaji maidan'],
  ['matunga', "Matunga, King's Circle", 'Central Mumbai', 19.0285, 72.8555, 'ruia college, vjti, kings circle'],
  ['sion', 'Sion Hospital', 'Central Mumbai', 19.037, 72.86, 'sion, ltmg'],
  ['wadala', 'Wadala', 'Central Mumbai', 19.017, 72.864, 'imax wadala, antop hill'],
  ['bkc', 'Bandra Kurla Complex', 'BKC', 19.0665, 72.8625, 'bkc, g block, diamond bourse, nita ambani cultural centre'],
  ['khar', 'Khar, Linking Road', 'Western suburbs', 19.069, 72.835, 'linking road, khar west'],
  ['santacruz', 'Santacruz', 'Western suburbs', 19.0825, 72.84, 'santa cruz, kalina'],
  ['juhu', 'Juhu Beach', 'Western suburbs', 19.0985, 72.8275, 'juhu, iskcon juhu'],
  ['t2', 'Airport Terminal 2', 'Andheri East', 19.0974, 72.8745, 'csmia, mumbai airport, sahar, bom, t2'],
  ['t1', 'Airport Terminal 1', 'Vile Parle East', 19.093, 72.853, 'domestic airport, t1'],
  ['vileparle', 'Vile Parle', 'Western suburbs', 19.0998, 72.843, 'parle, nmims, mithibai'],
  ['andheri', 'Andheri', 'Western suburbs', 19.1192, 72.846, 'andheri station, andheri west, andheri east'],
  ['seepz', 'SEEPZ', 'Andheri East', 19.126, 72.874, 'midc, marol industrial'],
  ['versova', 'Versova', 'Andheri West', 19.131, 72.817, 'seven bungalows, yari road'],
  ['sakinaka', 'Saki Naka', 'Andheri East', 19.1035, 72.887, 'sakinaka, chandivali'],
  ['powai', 'Powai, Hiranandani', 'Eastern suburbs', 19.1185, 72.909, 'hiranandani gardens, powai lake'],
  ['iitb', 'IIT Bombay', 'Powai', 19.1265, 72.915, 'iitb, iit powai'],
  ['goregaon', 'Goregaon', 'Western suburbs', 19.165, 72.849, 'film city, oberoi mall'],
  ['malad', 'Mindspace, Malad', 'Western suburbs', 19.18, 72.835, 'malad, inorbit mall, infinity'],
  ['kandivali', 'Kandivali', 'Western suburbs', 19.2045, 72.85, 'thakur village, kandivli'],
  ['borivali', 'Borivali', 'Western suburbs', 19.2292, 72.8565, 'national park, sgnp, borivli'],
  ['dahisar', 'Dahisar', 'Northern suburbs', 19.25, 72.862, 'dahisar check naka'],
  ['vasai', 'Vasai Road', 'Vasai-Virar', 19.3825, 72.833, 'vasai, bassein'],
  ['virar', 'Virar', 'Vasai-Virar', 19.4548, 72.812, 'virar station'],
  ['kurla', 'Kurla, Phoenix Marketcity', 'Eastern suburbs', 19.085, 72.889, 'marketcity, kurla, ltt'],
  ['ghatkopar', 'Ghatkopar', 'Eastern suburbs', 19.0862, 72.909, 'r city mall, ghatkopar station'],
  ['chembur', 'Chembur', 'Eastern suburbs', 19.0622, 72.9, 'diamond garden, chembur naka'],
  ['vikhroli', 'Vikhroli, Godrej One', 'Eastern suburbs', 19.1, 72.926, 'godrej one, vikhroli'],
  ['mulund', 'Mulund', 'Eastern suburbs', 19.1725, 72.9555, 'nirmal lifestyle'],
  ['thane', 'Thane', 'Thane', 19.186, 72.975, 'thane station, talao pali'],
  ['dombivli', 'Dombivli', 'Thane district', 19.218, 73.086, 'dombivali'],
  ['kalyan', 'Kalyan', 'Thane district', 19.235, 73.13, 'kalyan junction'],
  ['vashi', 'Vashi', 'Navi Mumbai', 19.065, 72.9985, 'inorbit vashi, palm beach'],
  ['nerul', 'Nerul, DY Patil Stadium', 'Navi Mumbai', 19.042, 73.025, 'dy patil stadium, nerul'],
  ['belapur', 'CBD Belapur', 'Navi Mumbai', 19.0195, 73.0385, 'konkan bhavan'],
  ['panvel', 'Panvel', 'Navi Mumbai', 18.991, 73.12, 'panvel station'],
];

export const zones: Zone[] = [
  { id: 'south', name: 'Island south', lat: 18.94, lon: 72.828, wait: 4 },
  { id: 'mid', name: 'Island central', lat: 19.01, lon: 72.838, wait: 4 },
  { id: 'bandra', name: 'Bandra-BKC', lat: 19.062, lon: 72.848, wait: 4 },
  { id: 'andheri', name: 'Andheri', lat: 19.115, lon: 72.852, wait: 5 },
  { id: 'north', name: 'Borivali', lat: 19.21, lon: 72.852, wait: 6 },
  { id: 'vasai', name: 'Vasai-Virar', lat: 19.41, lon: 72.825, wait: 9 },
  { id: 'kurla', name: 'Kurla-Chembur', lat: 19.07, lon: 72.89, wait: 5 },
  { id: 'powai', name: 'Powai-Vikhroli', lat: 19.12, lon: 72.92, wait: 6 },
  { id: 'thane', name: 'Thane', lat: 19.2, lon: 73.0, wait: 6 },
  { id: 'navi', name: 'Navi Mumbai', lat: 19.04, lon: 73.03, wait: 6 },
];

export const geo: Geography = {
  land: [
    [
      [18.893, 72.807], [18.905, 72.805], [18.914, 72.813], [18.925, 72.8205], [18.934, 72.8235], [18.944, 72.8225],
      [18.953, 72.816], [18.953, 72.808], [18.942, 72.7945], [18.952, 72.7965], [18.965, 72.8025], [18.975, 72.8065],
      [18.982, 72.8085], [18.99, 72.8135], [19.0, 72.811], [19.013, 72.8135], [19.025, 72.8145], [19.019, 72.8255],
      [19.03, 72.8345], [19.04, 72.8375], [19.046, 72.8345], [19.048, 72.826], [19.041, 72.8185], [19.055, 72.8195],
      [19.07, 72.8245], [19.09, 72.8255], [19.11, 72.8225], [19.13, 72.8125], [19.14, 72.8095], [19.15, 72.8175],
      [19.163, 72.8255], [19.17, 72.8195], [19.15, 72.8], [19.131, 72.792], [19.15, 72.7875], [19.19, 72.793],
      [19.235, 72.779], [19.275, 72.783], [19.305, 72.791], [19.322, 72.815], [19.323, 72.845], [19.31, 72.866],
      [19.294, 72.887], [19.288, 72.92], [19.278, 72.952], [19.248, 72.975], [19.22, 72.988], [19.2, 72.993],
      [19.18, 72.983], [19.15, 72.968], [19.11, 72.951], [19.075, 72.95], [19.052, 72.951], [19.03, 72.944],
      [19.006, 72.932], [18.998, 72.912], [19.012, 72.897], [19.027, 72.891], [19.019, 72.872], [19.0, 72.862],
      [18.98, 72.853], [18.96, 72.8505], [18.945, 72.844], [18.932, 72.8395], [18.92, 72.8355], [18.908, 72.8265],
      [18.899, 72.815],
    ],
    [
      [19.225, 73.001], [19.195, 73.003], [19.16, 72.993], [19.11, 72.984], [19.075, 72.984], [19.055, 72.991],
      [19.03, 73.004], [19.01, 73.011], [18.99, 73.023], [18.965, 73.032], [18.955, 73.075], [18.95, 73.175],
      [19.1, 73.185], [19.29, 73.185], [19.28, 73.1], [19.25, 73.03],
    ],
    [
      [19.336, 72.818], [19.35, 72.795], [19.4, 72.779], [19.45, 72.766], [19.49, 72.765], [19.495, 72.875],
      [19.42, 72.893], [19.345, 72.893], [19.326, 72.87], [19.333, 72.845],
    ],
  ],
  rivers: [
    [[19.142, 72.893], [19.12, 72.887], [19.1, 72.878], [19.082, 72.872], [19.07, 72.87], [19.06, 72.858], [19.052, 72.848], [19.046, 72.837]],
  ],
  roads: [
    { name: 'Western Express Highway', path: [[19.047, 72.841], [19.07, 72.848], [19.1, 72.854], [19.13, 72.857], [19.17, 72.858], [19.21, 72.866], [19.255, 72.869], [19.285, 72.888]] },
    { name: 'Eastern Express Highway', path: [[19.045, 72.866], [19.06, 72.885], [19.08, 72.908], [19.11, 72.932], [19.15, 72.954], [19.185, 72.964], [19.22, 72.976]] },
    { name: 'Eastern Freeway', path: [[18.945, 72.841], [18.975, 72.8495], [19.0, 72.859], [19.02, 72.873], [19.045, 72.896]] },
    { name: 'Sea Link', path: [[19.016, 72.8155], [19.028, 72.811], [19.04, 72.8145], [19.046, 72.825]] },
    { name: 'JVLR', path: [[19.134, 72.857], [19.137, 72.878], [19.123, 72.9], [19.126, 72.918], [19.128, 72.937]] },
    { name: 'Sion-Panvel Highway', path: [[19.043, 72.866], [19.052, 72.9], [19.049, 72.935], [19.064, 72.99], [19.045, 73.02], [19.02, 73.045], [18.995, 73.11]] },
    { name: 'Palm Beach Road', path: [[19.068, 72.992], [19.045, 73.003], [19.02, 73.018]] },
  ],
  labels: [
    { text: 'ARABIAN SEA', at: [19.03, 72.765] },
    { text: 'THANE CREEK', at: [19.085, 72.967] },
    { text: 'NAVI MUMBAI', at: [19.09, 73.06] },
    { text: 'SALSETTE', at: [19.205, 72.91] },
  ],
};

export const autoBan = { maxLat: 19.0448, maxLon: 72.892 };
