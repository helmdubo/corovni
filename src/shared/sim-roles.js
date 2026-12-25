// Shared by the lobby, HUD and the authoritative simulation.
export const PREP = 15
export const DURATION = 210
export const DASH_CD = 3.5

const weapon = (hp, speed, range, damage, period, projectile) => (
  { hp, speed, range, damage, period, projectile }
)
const craft = (id, name, cost, description) => ({ id, name, cost, description, max: 2 })

const might = craft('might', 'Заточка', 4, '+18% к урону оружия за уровень')
const mail = craft('mail', 'Кольчуга', 4, '+25 здоровья за уровень, сразу лечит на 25')
const boots = craft('boots', 'Сапоги', 3, '+9% к скорости за уровень')
const charm = craft('charm', 'Амулет', 4, 'Перезарядка умения короче на 15% за уровень')
const tools = craft('tools', 'Отмычки', 3, 'Вскрытие и подбор на 20% быстрее за уровень')

export const ROLES = [
  {
    id: 'driver', name: 'Возница', ability: 'Галоп', cooldown: 13,
    description: 'Разгоняет повозку на 5 секунд и снимает замедление.',
    passive: 'Веди упряжку в радиусе 7 м. Смещайся от центра дороги, чтобы повернуть.',
    ...weapon(150, 5.7, 3.5, 18, 0.74),
    crafts: [craft('shoes', 'Подковы', 5, 'Караван едет на 5% быстрее за уровень'), mail, charm],
  },
  {
    id: 'warden', name: 'Страж', ability: 'Купол', cooldown: 16,
    description: 'Отбрасывает гномов от груза и защищает повозку на 3 секунды.',
    passive: 'Веди упряжку в радиусе 7 м. Рядом с возницей караван едет быстрее.',
    ...weapon(190, 5.25, 2.9, 21, 0.86),
    crafts: [might, mail, charm],
  },
  {
    id: 'smith', name: 'Кузнец', ability: 'Полевой ремонт', cooldown: 17,
    description: 'Из любой точки чинит 55 брони и лечит эльфов у повозки.',
    passive: 'Снаряди караван на старте. У кузницы в начале пути припасы копятся быстрее.',
    ...weapon(155, 5.4, 2.9, 22, 0.9),
    crafts: [
      craft('plating', 'Обшивка', 5, '+40 к запасу брони повозки за уровень'),
      craft('springs', 'Рессоры', 5, 'По 2 ед. брони в секунду за уровень вне боя'),
      craft('spikes', 'Шипы', 5, 'Повозка отражает 12% урона вблизи за уровень'),
    ],
  },
  {
    id: 'ranger', name: 'Следопыт', ability: 'Веер стрел', cooldown: 9,
    description: 'Выпускает сразу 5 стрел веером, каждая замедляет цель.',
    passive: 'Перехватывай гномов с сундуками и возвращай добычу.',
    ...weapon(120, 5.95, 12.5, 17, 0.9, 'arrow'),
    crafts: [might, boots, charm],
  },
  {
    id: 'healer', name: 'Целитель', ability: 'Цветение', cooldown: 13,
    description: 'Лечит союзников в радиусе 8 м на 45 здоровья и снимает оглушение.',
    passive: 'Рядом с повозкой вся команда попадает в круг лечения.',
    ...weapon(125, 5.55, 10.5, 13, 0.82, 'spark'),
    crafts: [boots, mail, charm],
  },
  {
    id: 'breaker', name: 'Взломщик', ability: 'Раскол', cooldown: 11,
    description: 'Бьёт в радиусе 4 м и наносит 65 урона броне повозки.',
    passive: 'Разбей броню, затем удерживай E рядом с грузом.',
    ...weapon(165, 5.3, 3.1, 22, 0.9),
    crafts: [might, mail, tools],
  },
  {
    id: 'thief', name: 'Вор', ability: 'Ускользание', cooldown: 12,
    description: 'Ускоряется на 3 секунды, первые 1,2 секунды неуязвим.',
    passive: 'Быстрее вскрывает груз и меньше теряет скорость с сундуком.',
    ...weapon(115, 6.15, 2.6, 12, 0.51),
    crafts: [tools, boots, mail],
  },
  {
    id: 'sapper', name: 'Подрывник', ability: 'Фугас', cooldown: 12,
    description: 'Закладывает мину. Взрыв бьёт по эльфам и тормозит повозку.',
    passive: 'Кидай бомбы из укрытия, заложи фугас перед упряжкой.',
    ...weapon(125, 5.5, 9.5, 21, 1.28, 'bomb'),
    crafts: [might, boots, charm],
  },
  {
    id: 'hunter', name: 'Ловчий', ability: 'Гарпун', cooldown: 10,
    description: 'Выпускает крюк, который притягивает и оглушает первого эльфа.',
    passive: 'Оттаскивай защитников от упряжки и прикрывай носильщиков.',
    ...weapon(135, 5.6, 12, 18, 0.92, 'bolt'),
    crafts: [might, mail, charm],
  },
  {
    id: 'brute', name: 'Громила', ability: 'Землетрясение', cooldown: 13,
    description: 'Бьёт по земле, оглушает и отбрасывает эльфов в радиусе 5 м.',
    passive: 'Расчисти путь к грузу и защити вора во время взлома.',
    ...weapon(200, 5, 3.15, 26, 1.05),
    crafts: [might, mail, boots],
  },
]
