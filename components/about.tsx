import { SectionTitle } from "./gallery"

const STATIONS = [
  "Москва-Курская",
  "Серп и Молот",
  "Нижегородская (Карачарово)",
  "Чухлинка",
  "Кусково",
  "Новогиреево",
  "Реутов",
  "Никольское",
  "Салтыковская",
  "Кучино",
  "Ольгино",
  "Железнодорожная",
  "Чёрное",
  "Заря",
  "Купавна",
  "Вишняково (33-й километр)",
  "Электроугли",
  "Поселок Воровского (43-й километр)",
  "Храпуново",
  "Есино",
  "Фрязево",
  "Казанское",
  "Вохна",
  "Павловский Посад",
  "Назарьево",
  "Дрезна",
  "Кабаново",
  "87-й километр",
  "Орехово-Зуево",
  "Крутое",
  "Войново",
  "Усад",
  "Глубоково",
  "Покров",
  "113-й километр",
  "Омутище",
  "Леоново",
  "Петушки",
]

export function About() {
  return (
    <section id="about" className="border-b border-lime-400/20 bg-black">
      <div className="mx-auto max-w-7xl px-6 py-20">
        <SectionTitle eyebrow="06 / info" title="О проекте" />
        <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-2">
          <div
            className="space-y-4 text-white/70"
            style={{ fontFamily: "'Courier New', monospace", lineHeight: 1.7 }}
          >
            <p>
              Этот сайт — независимый архив граффити-сцены Горьковского направления Московской железной
              дороги. От Курского вокзала до Петушков, через Чухлинку, Новогиреево, Никольское и другие
              легендарные hall of fame.
            </p>
            <p>
              Здесь собраны работы, снятые с начала 2000-х. Цель — сохранить хронику направления: имена,
              поезда, перегоны, моменты.
            </p>
            <p className="text-lime-400">{"// архив пополняется присланными материалами."}</p>
          </div>

          <div>
            <div
              className="tracking-[0.3em] text-white/40"
              style={{ fontFamily: "'Courier New', monospace", fontSize: 11 }}
            >
              СТАНЦИИ НАПРАВЛЕНИЯ
            </div>
            <div className="mt-4 flex flex-wrap gap-1">
              {STATIONS.map((s, i) => (
                <span
                  key={s}
                  className="flex items-center gap-1 border border-white/10 px-2 py-1 text-white/70"
                  style={{ fontFamily: "'Courier New', monospace", fontSize: 11 }}
                >
                  <span className="text-lime-400">{String(i + 1).padStart(2, "0")}</span> {s}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

export function Footer() {
  return (
    <footer className="bg-black">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-6 py-10 md:flex-row md:items-center">
        <div
          className="text-white/40"
          style={{ fontFamily: "'Courier New', monospace", fontSize: 11 }}
        >
          © 2026 GORKY LINE GRAFFITI ARCHIVE · независимый проект · не призываем к порче имущества
        </div>
        <div
          className="flex gap-4 text-white/40"
          style={{ fontFamily: "'Courier New', monospace", fontSize: 11 }}
        >
          <a href="#" className="hover:text-lime-400">
            TELEGRAM
          </a>
          <a href="#" className="hover:text-lime-400">
            INSTAGRAM
          </a>
          <a href="#" className="hover:text-lime-400">
            VK
          </a>
          <a href="/admin" className="text-white/20 hover:text-lime-400">
            ADMIN
          </a>
        </div>
      </div>
    </footer>
  )
}
