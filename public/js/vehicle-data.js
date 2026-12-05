// Daftar merk & tipe kendaraan yang umum di Indonesia.
// Data statis (tanpa build step) dan mudah ditambah. Tipe di sini = model,
// mis. merk "Honda" -> tipe "Beat". Pengguna tetap bisa memilih "Lainnya"
// lalu mengetik sendiri untuk kendaraan yang tidak ada di daftar.
//
// Tips menambah merek/model baru: cukup tambahkan entri di KENDARAAN.
// MERK dan tipeDari() otomatis mengikuti.
export const LAIN = '__lain';

export const KENDARAAN = {
  Motor: {
    Alva: ['One', 'Cervo', 'N1'],
    Aprilia: ['SR 150', 'SXR 160', 'RS 660', 'RSV4', 'Tuono 660', 'Tuareg 660'],
    Bajaj: ['Pulsar 200NS', 'Pulsar 180', 'Pulsar 220F', 'Avenger 220', 'Dominar 400'],
    Benelli: ['Patagonian Eagle 250', 'TRK 251', 'TRK 502', 'Leoncino 250', '502C', 'TNT 25', 'TNT 135', 'RFS 150i', 'Zafferano 250'],
    'BMW Motorrad': ['G 310 R', 'G 310 GS', 'F 750 GS', 'F 850 GS', 'R 1250 GS', 'S 1000 RR', 'C 400 GT', 'R nineT'],
    CFMoto: ['Papio', 'NK 250', 'NK 400', '250SR', '300SR', '450SR', '650MT', '800MT'],
    Ducati: ['Monster', 'Scrambler', 'Multistrada', 'Panigale V2', 'Panigale V4', 'Diavel', 'Hypermotard', 'Streetfighter V4'],
    Gesits: ['G1', 'G2'],
    'Harley-Davidson': ['Iron 883', 'Forty-Eight', 'Street 750', 'Street Bob', 'Fat Boy', 'Nightster', 'Pan America 1250'],
    Honda: ['Beat', 'Beat Street', 'Scoopy', 'Genio', 'Stylo 160', 'Vario 125', 'Vario 150', 'Vario 160', 'PCX 160', 'ADV 160', 'Forza 250', 'CBR 150R', 'CBR 250RR', 'CBR 500R', 'CB150R Streetfire', 'CB150 Verza', 'CB150X', 'Sonic 150R', 'Revo', 'Supra X 125', 'Supra GTR 150', 'CRF150L', 'CRF250L', 'CRF250 Rally', 'X-ADV 750', 'Rebel 500', 'Monkey 125', 'Grom', 'CT125 Hunter Cub', 'EM1 e:', 'PCX Electric'],
    Husqvarna: ['Svartpilen 250', 'Vitpilen 250', 'Svartpilen 401'],
    Kawasaki: ['Ninja 150', 'Ninja 250', 'Ninja 300', 'Ninja 400', 'Ninja 650', 'Ninja ZX-6R', 'Ninja ZX-10R', 'W175', 'W250', 'D-Tracker 150', 'Versys 250', 'Versys 650', 'KLX 150', 'KLX 250', 'Z250', 'Z400', 'Z900', 'ER-6N', 'Estrella', 'Eliminator 250', 'Vulcan S', 'J300'],
    Keeway: ['Superlight 200', 'RKV 200', 'K-Light 200', 'Vieste 300'],
    KTM: ['Duke 200', 'Duke 250', 'Duke 390', 'RC 200', 'RC 250', 'RC 390', 'Adventure 250', 'Adventure 390'],
    Kymco: ['Like 125', 'Racing King 180', 'Xciting 250', 'AK 550'],
    Minerva: ['Raptor', 'Megelli 250', 'Sachs 250'],
    'Moto Guzzi': ['V7', 'V9', 'V85 TT'],
    'MV Agusta': ['Brutale 800', 'F3 800', 'Dragster 800'],
    Niu: ['NQi', 'MQi', 'UQi'],
    Piaggio: ['Liberty 125', 'Medley 150', 'Beverly 300'],
    Polytron: ['Fox 500', 'Fox-R', 'G3', 'Z3', 'Z4'],
    'Royal Enfield': ['Bullet 350', 'Classic 350', 'Hunter 350', 'Meteor 350', 'Himalayan 411', 'Scram 411', 'Interceptor 650', 'Continental GT 650'],
    Selis: ['Agats', 'Garuda', 'E-Moped', 'Marlin'],
    Suzuki: ['Satria F150', 'Satria 2-Tak', 'Nex II', 'Address', 'Avenis 125', 'GSX-R150', 'GSX-S150', 'Gixxer SF 250', 'V-Strom 250', 'Thunder 125', 'Smash', 'Shogun', 'Spin', 'Arashi', 'Skywave', "Let's", 'Hayabusa', 'Bandit 250', 'GSX-R1000', 'GSX-S1000'],
    SYM: ['Symphony 125', 'Jet 14', 'Cruisym 250', 'Maxsym 400'],
    Triumph: ['Bonneville T100', 'Street Twin', 'Speed Twin 900', 'Trident 660', 'Tiger 900', 'Scrambler 1200'],
    TVS: ['Apache RTR 160', 'Apache RTR 200', 'Ntorq 125', 'Dazz 110', 'XL100'],
    'United Motor': ['X200', 'X180', 'X250', 'T-Series'],
    Vespa: ['LX 125', 'S 125', 'Sprint 150', 'Primavera 150', 'GTS 300', 'GTV 300', 'Elettrica'],
    Viar: ['Q1', 'X1', 'Rambo', 'Karya', '400'],
    Voge: ['250RR', '300 Rally', '500DS', '525DSX'],
    Yamaha: ['Mio', 'Mio Z', 'Mio Soul', 'Fino 125', 'Freego', 'Lexi 125', 'Gear 125', 'NMAX 155', 'Aerox 155', 'XMAX 250', 'Nouvo', 'Jupiter Z', 'Jupiter Z1', 'Jupiter MX', 'Vega Force', 'X-Ride 125', 'Byson', 'Vixion', 'Scorpio', 'R15', 'R25', 'MT-15', 'MT-25', 'XSR 155', 'RX King', 'Crypton', 'Xeon', 'YZF-R1', 'YZF-R6', 'TMAX 560', 'Tenere 700', 'XTZ 250'],
    Zero: ['FX', 'FXE', 'S', 'SR', 'DS', 'DSR'],
    Zontes: ['ZT350', 'ZT310'],
  },

  Mobil: {
    'Alfa Romeo': ['Giulia', 'Stelvio', 'Giulietta', '156', '147'],
    Audi: ['A1', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'Q2', 'Q3', 'Q5', 'Q7', 'Q8', 'TT', 'R8', 'e-tron', 'Q4 e-tron', 'Q8 e-tron'],
    BAIC: ['BJ30', 'BJ40', 'X55', 'X7'],
    Bentley: ['Continental GT', 'Flying Spur', 'Bentayga'],
    BMW: ['Seri 1', 'Seri 2', 'Seri 3', 'Seri 4', 'Seri 5', 'Seri 6', 'Seri 7', 'Seri 8', 'X1', 'X2', 'X3', 'X4', 'X5', 'X6', 'X7', 'XM', 'Z4', 'i3', 'i4', 'i5', 'i7', 'iX', 'iX1', 'iX3', 'M2', 'M3', 'M4', 'M5', 'M8'],
    BYD: ['Atto 3', 'Dolphin', 'Seal', 'Sealion 6', 'Sealion 7', 'M6', 'e6', 'Tang', 'Han', 'Song Plus', 'Yuan Plus'],
    Changan: ['Alsvin', 'CS35 Plus', 'CS55 Plus', 'CS75 Plus', 'Hunter', 'Lumin', 'Deepal S07'],
    Chery: ['Omoda 5', 'Omoda E5', 'Tiggo 5x', 'Tiggo 7 Pro', 'Tiggo 8', 'Tiggo 8 Pro', 'Tiggo 9', 'QQ', 'iCar 03'],
    Chevrolet: ['Spark', 'Aveo', 'Captiva', 'Spin', 'Orlando', 'Trax', 'Tracker', 'Malibu', 'Cruze', 'Trailblazer', 'Colorado', 'Blazer', 'Tahoe', 'Suburban', 'Silverado', 'Camaro', 'Bolt'],
    Citroen: ['C3', 'C3 Aircross', 'C4', 'C5', 'C5 Aircross', 'C6', 'C-Elysee', 'Berlingo', 'Grand C4 Picasso', 'Dispatch', 'Jumpy', 'Relay'],
    Daihatsu: ['Ayla', 'Sigra', 'Xenia', 'Terios', 'Rocky', 'Sirion', 'Gran Max', 'Luxio', 'Thor', 'Copen', 'Espass', 'Zebra', 'Feroza', 'Taruna', 'Charade'],
    Denza: ['D9', 'N7', 'N8'],
    DFSK: ['Glory 580', 'Glory 560', 'E1', 'E3', 'Gelly', 'Super Cab'],
    Ferrari: ['Portofino', 'Roma', '296 GTB', 'SF90 Stradale', 'F8 Tributo', '812', 'Purosangue'],
    Fiat: ['500', 'Panda', 'Linea', 'Punto', 'Doblo', '500X'],
    Ford: ['Fiesta', 'Focus', 'EcoSport', 'Escape', 'Everest', 'Ranger', 'Explorer', 'Expedition', 'Mustang', 'F-150', 'Bronco', 'Edge', 'Fusion', 'Taurus', 'Territory', 'Laser', 'Lynx', 'Festiva'],
    'GAC Aion': ['Aion Y', 'Aion Y Plus', 'Aion V', 'Aion S', 'Aion LX', 'Hyptec HT', 'Hyptec SSR'],
    Geely: ['Coolray', 'Emgrand', 'EX5', 'Okavango', 'Binrui', 'Preface', 'Xingyue'],
    GWM: ['Haval H6', 'Haval Jolion', 'Tank 300', 'Tank 500', 'Ora 07', 'Ora Good Cat'],
    Honda: ['Brio', 'Mobilio', 'BR-V', 'HR-V', 'CR-V', 'WR-V', 'Elevate', 'City', 'Civic', 'Accord', 'Jazz', 'Freed', 'Odyssey', 'CR-Z', 'Insight', 'Fit', 'Stream', 'Airwave', 'Step WGN'],
    Hongqi: ['H5', 'H9', 'HS5', 'E-HS9', 'E-QM5'],
    Hyundai: ['Creta', 'Stargazer', 'Ioniq 5', 'Ioniq 6', 'Tucson', 'Accent', 'Santa Fe', 'Palisade', 'Kona', 'Elantra', 'i10', 'i20', 'i30', 'Grand i10', 'Starex', 'H-1', 'Veloster'],
    Isuzu: ['Panther', 'Traga', 'D-Max', 'MU-X', 'Elf', 'NKR', 'Giga', 'Bison', 'Rodeo', 'Ascender'],
    Jaguar: ['XE', 'XF', 'XJ', 'F-Type', 'F-Pace', 'E-Pace', 'I-Pace'],
    Jeep: ['Wrangler', 'Cherokee', 'Grand Cherokee', 'Compass', 'Renegade', 'Gladiator', 'Commander'],
    Jetour: ['X70', 'X70 Plus', 'X90', 'Dashing', 'Traveler', 'T2'],
    Kia: ['Sonet', 'Seltos', 'Carnival', 'Rio', 'Picanto', 'Sportage', 'Sorento', 'EV6', 'EV9', 'Carens', 'Cerato', 'K5', 'Soul', 'Optima', 'Forte'],
    Lamborghini: ['Huracan', 'Aventador', 'Urus', 'Revuelto'],
    'Land Rover': ['Defender', 'Discovery', 'Discovery Sport', 'Range Rover', 'Range Rover Sport', 'Range Rover Evoque', 'Range Rover Velar', 'Freelander'],
    Leapmotor: ['T03', 'C11'],
    Lexus: ['CT', 'IS', 'ES', 'GS', 'LS', 'UX', 'NX', 'RX', 'GX', 'LX', 'LM', 'RC', 'LC', 'RZ'],
    Lotus: ['Emira', 'Eletre'],
    Maserati: ['Ghibli', 'Quattroporte', 'Levante', 'Grecale', 'MC20'],
    Maxus: ['Mifa 9', 'EG10', 'eTerron 9', 'T60', 'D90', 'G50', 'G90'],
    Mazda: ['Mazda 2', 'Mazda 3', 'Mazda 6', 'CX-3', 'CX-5', 'CX-8', 'CX-9', 'CX-30', 'MX-5', 'BT-50', 'Premacy', 'Tribute', 'E2000'],
    'Mercedes-Benz': ['A-Class', 'B-Class', 'C-Class', 'E-Class', 'S-Class', 'CLA', 'CLS', 'GLA', 'GLB', 'GLC', 'GLE', 'GLS', 'G-Class', 'V-Class', 'Sprinter', 'EQA', 'EQB', 'EQC', 'EQE', 'EQS', 'AMG GT', 'SL', 'Maybach'],
    MG: ['MG3', 'MG4', 'MG5', 'ZS', 'ZS EV', 'HS', 'RX5', 'Marvel R', 'Cyberster'],
    Mini: ['Cooper', 'Countryman', 'Clubman', 'Aceman'],
    Mitsubishi: ['Xpander', 'Xpander Cross', 'Pajero Sport', 'Outlander', 'Outlander PHEV', 'Eclipse Cross', 'L300', 'Triton', 'Mirage', 'Attrage', 'Colt Diesel', 'Fuso', 'Delica', 'Montero', 'Pajero', 'Lancer', 'Evolution', 'Minicab'],
    Neta: ['V', 'X', 'S', 'Aya', 'GT'],
    Nissan: ['Grand Livina', 'Livina', 'X-Trail', 'Kicks', 'March', 'Navara', 'Terra', 'Serena', 'Elgrand', 'Juke', 'Murano', 'Teana', 'Sylphy', 'Note', 'Leaf', 'Magnite', 'Patrol', 'Frontier'],
    Opel: ['Astra', 'Corsa', 'Insignia', 'Mokka'],
    Peugeot: ['205', '206', '207', '208', '2008', '3008', '308', '408', '508', '5008', '307', '406', '407', '607', 'Partner', 'Expert', 'Traveller', 'e-2008'],
    Polestar: ['Polestar 2', 'Polestar 3', 'Polestar 4'],
    Porsche: ['911', '718 Cayman', '718 Boxster', 'Panamera', 'Macan', 'Cayenne', 'Taycan'],
    Proton: ['Wira', 'Satria', 'Savvy', 'Gen-2', 'Exora', 'Persona', 'Saga'],
    Renault: ['Kwid', 'Koleos', 'Captur', 'Megane', 'Clio', 'Duster', 'Logan', 'Sandero', 'Espace', 'Scenic', 'Zoe'],
    'Rolls-Royce': ['Ghost', 'Phantom', 'Cullinan', 'Wraith', 'Dawn', 'Spectre'],
    Seres: ['3', '5', '7', 'M5', 'M7'],
    Skoda: ['Fabia', 'Octavia', 'Superb', 'Kodiaq', 'Karoq', 'Kamiq', 'Scala', 'Enyaq'],
    Smart: ['#1', '#3', 'Fortwo', 'Forfour'],
    SsangYong: ['Rexton', 'Korando', 'Actyon', 'Tivoli'],
    Subaru: ['Impreza', 'WRX', 'WRX STI', 'Legacy', 'Forester', 'XV', 'Crosstrek', 'Outback', 'BRZ', 'Ascent', 'Levorg'],
    Suzuki: ['Ertiga', 'XL7', 'Ignis', 'Swift', 'Baleno', 'Fronx', 'Jimny', 'APV', 'Carry', 'SX4 S-Cross', 'Vitara', 'Grand Vitara', 'Kizashi', 'Splash', 'Aerio', 'Esteem', 'Forsa', 'Katana', 'Invicto', 'e-Vitara'],
    Tesla: ['Model 3', 'Model Y', 'Model S', 'Model X', 'Cybertruck'],
    Toyota: ['Agya', 'Calya', 'Avanza', 'Veloz', 'Raize', 'Rush', 'Yaris', 'Yaris Cross', 'Sienta', 'Innova', 'Innova Zenix', 'Fortuner', 'Hilux', 'Camry', 'Corolla', 'Corolla Altis', 'Corolla Cross', 'C-HR', 'Alphard', 'Vellfire', 'Land Cruiser', 'Land Cruiser Prado', 'Hiace', 'GR86', 'Supra', 'bZ4X', 'Kijang', 'Kijang Innova', 'Vios', 'Etios', 'Starlet', 'Soluna', 'Nav1'],
    VinFast: ['VF 3', 'VF 5', 'VF 6', 'VF 7', 'VF 8', 'VF 9'],
    Volkswagen: ['Polo', 'Golf', 'Tiguan', 'Touareg', 'Passat', 'Jetta', 'Beetle', 'Scirocco', 'Amarok', 'Touran', 'Sharan', 'ID.4', 'ID.6', 'Arteon', 'Vento', 'Lavida'],
    Volvo: ['S40', 'S60', 'S80', 'S90', 'V40', 'V60', 'V90', 'XC40', 'XC60', 'XC90', 'C40', 'EX30', 'EX90'],
    Wuling: ['Almaz', 'Cortez', 'Confero', 'Formo', 'Air EV', 'Binguo EV', 'Cloud EV', 'E230', 'Strada', 'Hongguang'],
    Xpeng: ['G6', 'G9', 'X9', 'P7'],
    Zeekr: ['X', '001', '009', '7X'],
  },
};

// Daftar merk siap pakai untuk <select>. "Semua" dipakai filter pencarian
// publik yang belum memilih jenis kendaraan.
const urut = (list) => [...list].sort((a, b) => a.localeCompare(b, 'id'));
export const MERK = {
  Motor: urut(Object.keys(KENDARAAN.Motor)),
  Mobil: urut(Object.keys(KENDARAAN.Mobil)),
  Semua: urut([...new Set([...Object.keys(KENDARAAN.Motor), ...Object.keys(KENDARAAN.Mobil)])]),
};

const TAHUN_TERAKHIR = new Date().getFullYear() + 1;
export const TAHUN = Array.from({ length: TAHUN_TERAKHIR - 1990 + 1 }, (_, i) => TAHUN_TERAKHIR - i);

// Tipe untuk merk tertentu; jenis "Semua" mencari di kedua daftar.
export function tipeDari(jenis, merk) {
  if (!merk) return [];
  if (jenis === 'Semua') return [...(KENDARAAN.Motor[merk] || []), ...(KENDARAAN.Mobil[merk] || [])];
  return KENDARAAN[jenis]?.[merk] || [];
}
