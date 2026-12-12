#include "TrayMenu.h"
#include "ApplicationPreferences.h"

#include <QActionGroup>
#include <QApplication>
#include <QPainter>
#include <QPainterPath>
#include <QProxyStyle>
#include <QStyleOptionMenuItem>
#include <QToolTip>

#include <algorithm>
#include <iterator>

namespace DesktopSceneEngine::Player
{
namespace
{
QString text(const char* source)
{
    return QCoreApplication::translate("ApplicationCoordinator", source);
}

struct Appearance
{
    const char* id;
    const char* label;
    QRgb paper, ink, accent, swatch;
};

constexpr Appearance looks[] = {
    {"dusk", "Dusk",                      0x182229, 0xf0f6f7, 0x92e5ce, 0x273d49},
    {"marlboro", "Marlboro",             0xffffff, 0x151518, 0xd50811, 0xffffff},
    {"ferrari", "Scuderia Ferrari",      0x1b1b1e, 0xfffcf5, 0xffdf16, 0xda0b20},
    {"redbull", "Oracle Red Bull Racing", 0x101a37, 0xfafaff, 0xffc833, 0x162752},
    {"miku", "Hatsune Miku · Original",  0xf8fbfd, 0x152437, 0x007c84, 0x84efec},
    {"miku-orbit", "Hatsune Miku · Orbit", 0xf8fbfd, 0x152437, 0x007c84, 0x17243a},
};

enum class Glyph { None, App, Display, Show, All, Deploy, Close, Theme, Swatch };

void mark(QAction* action, Glyph glyph)
{
    action->setProperty("trayGlyph", static_cast<int>(glyph));
}

void drawSwatch(QPainter& p, const Appearance& look)
{
    const auto id = QLatin1StringView(look.id);
    p.setPen(Qt::NoPen);
    p.setBrush(QColor(look.swatch));
    p.drawRoundedRect(QRectF(0, 1, 18, 16), 3, 3);
    if (id == "dusk")
    {
        QPainterPath wave;
        wave.moveTo(1, 10);
        wave.cubicTo(6, 1, 12, 17, 17, 8);
        p.setPen(QPen(QColor(look.accent), 2));
        p.drawPath(wave);
    }
    else if (id == "marlboro")
    {
        p.setBrush(QColor(look.accent));
        p.drawPolygon(QPolygonF{{1,2},{17,2},{17,12},{9,8},{1,12}});
    }
    else if (id == "ferrari")
    {
        p.setPen(QPen(Qt::white, 2));
        for (int x : {5, 10})
            p.drawPolyline(QPolygon{{x,4},{x+3,9},{x,14}});
    }
    else if (id == "redbull")
    {
        p.setBrush(QColor(look.accent));
        p.drawEllipse(QRectF(7, 3, 9, 9));
        p.setBrush(QColor(0xf71f46));
        p.drawPolygon(QPolygonF{{1,11},{17,6},{13,11},{1,14}});
    }
    else if (id == "miku")
    {
        p.setPen(QPen(QColor(look.ink), 1.6));
        p.drawPolygon(QPolygonF{{2,6},{6,4},{9,11},{5,14}});
        p.drawPolygon(QPolygonF{{16,6},{12,4},{9,11},{13,14}});
    }
    else
    {
        p.save();
        p.translate(9, 9);
        p.rotate(-30);
        p.setPen(QPen(QColor(0x81edeb), 1.2));
        p.drawEllipse(QRectF(-8, -3, 16, 6));
        p.restore();
        p.setBrush(QColor(0xff5389));
        p.drawEllipse(QRectF(7, 7, 4, 4));
    }
    p.setBrush(Qt::NoBrush);
    p.setPen(QPen(QColor(130,130,130,115), 1));
    p.drawRoundedRect(QRectF(.5, 1.5, 17, 15), 3, 3);
}

void drawIcon(QPainter& p, const QAction& action, QColor accent, bool dark)
{
    p.setPen(QPen(accent, 1.45, Qt::SolidLine, Qt::RoundCap, Qt::RoundJoin));
    switch (static_cast<Glyph>(action.property("trayGlyph").toInt()))
    {
    case Glyph::App:
        QApplication::windowIcon().paint(&p, QRect(0, 0, 18, 18));
        break;
    case Glyph::Display:
        p.drawRoundedRect(QRectF(1.5, 2.5, 15, 10.5), 1.7, 1.7);
        p.drawLine(QLineF(9, 13, 9, 16));
        p.drawLine(QLineF(6, 16, 12, 16));
        break;
    case Glyph::Show:
        p.drawPolyline(QPolygonF{{7,4},{2,4},{2,16},{14,16},{14,11}});
        p.drawPolyline(QPolygonF{{10,2},{16,2},{16,8}});
        p.drawLine(QLineF(16,2,7,11));
        break;
    case Glyph::All:
        p.drawRoundedRect(QRectF(1.5,6.5,11,9),1,1);
        p.drawPolyline(QPolygonF{{5,4},{5,2.5},{16.5,2.5},{16.5,12},{15,12}});
        break;
    case Glyph::Deploy:
        p.drawRoundedRect(QRectF(1.5,2.5,15,13),1.6,1.6);
        p.setBrush(accent);
        if (action.data().toBool()) p.drawRect(QRectF(7, 7, 4, 4));
        else p.drawPolygon(QPolygonF{{7.5,6.5},{11.5,9},{7.5,11.5}});
        break;
    case Glyph::Close:
        p.setPen(QPen(QColor(dark ? 0xff897e : 0xd22132),1.65,Qt::SolidLine,Qt::RoundCap));
        p.drawLine(QLineF(4,4,14,14));
        p.drawLine(QLineF(4,14,14,4));
        break;
    case Glyph::Theme:
        p.drawEllipse(QRectF(2,2,14,14));
        p.setBrush(accent);
        p.drawChord(QRectF(2,2,14,14),45*16,180*16);
        break;
    case Glyph::Swatch:
        drawSwatch(p, looks[action.data().toInt()]);
        break;
    case Glyph::None: break;
    }
}

class TrayStyle final : public QProxyStyle
{
public:
    TrayStyle() : QProxyStyle(QStringLiteral("Fusion")) {}
    const Appearance* look = &looks[0];

    int pixelMetric(PixelMetric metric, const QStyleOption* opt, const QWidget* widget) const override
    {
        if (metric == PM_MenuPanelWidth) return 1;
        if (metric == PM_MenuHMargin || metric == PM_MenuVMargin) return 4;
        return QProxyStyle::pixelMetric(metric, opt, widget);
    }

    QSize sizeFromContents(ContentsType type, const QStyleOption* opt, const QSize& size, const QWidget* widget) const override
    {
        if (type != CT_MenuItem) return QProxyStyle::sizeFromContents(type, opt, size, widget);
        const auto& item = *static_cast<const QStyleOptionMenuItem*>(opt);
        if (item.menuItemType == QStyleOptionMenuItem::Separator) return {1, 9};
        const bool sub = item.menuItemType == QStyleOptionMenuItem::SubMenu;
        const auto width = item.fontMetrics.horizontalAdvance(item.text.section(u'\n', 0, 0)) + 68;
        return {std::clamp(width, sub ? 220 : 134, 310), item.text.contains(u'\n') ? 50 : 33};
    }

    void drawPrimitive(PrimitiveElement part, const QStyleOption* opt, QPainter* p, const QWidget* widget) const override
    {
        if (part == PE_FrameMenu) return;
        if (part != PE_PanelMenu) return QProxyStyle::drawPrimitive(part, opt, p, widget);
        p->fillRect(opt->rect, QColor(look->paper));
        auto edge = QColor(look->ink);
        edge.setAlpha(40);
        p->setPen(edge);
        p->drawRect(opt->rect.adjusted(0, 0, -1, -1));
    }

    void drawControl(ControlElement part, const QStyleOption* opt, QPainter* p, const QWidget* widget) const override
    {
        if (part == CE_MenuEmptyArea) return;
        if (part != CE_MenuItem) return QProxyStyle::drawControl(part, opt, p, widget);
        const auto& item = *static_cast<const QStyleOptionMenuItem*>(opt);
        const auto r = item.rect;
        const auto ink = QColor(look->ink), accent = QColor(look->accent);
        auto muted = ink;
        muted.setAlpha(168);
        if (item.menuItemType == QStyleOptionMenuItem::Separator)
        {
            muted.setAlpha(35);
            p->fillRect(QRect(r.x()+8, r.center().y(), r.width()-16, 1), muted);
            return;
        }
        const auto* action = static_cast<const QMenu*>(widget)->actionAt(r.center());
        if (!action) return;
        p->save();
        p->setRenderHint(QPainter::Antialiasing);
        if (!(item.state & State_Enabled)) p->setOpacity(.43);
        else if ((item.state & State_Selected) || item.checked)
        {
            auto wash = accent;
            wash.setAlpha(item.state & State_Selected ? 36 : 19);
            p->setBrush(wash);
            p->setPen(Qt::NoPen);
            p->drawRoundedRect(r, 5, 5);
        }
        p->save();
        p->translate(r.left()+9, r.center().y()-9);
        drawIcon(*p, *action, accent, ink.lightness() > 128);
        p->restore();

        const bool branch = item.menuItemType == QStyleOptionMenuItem::SubMenu;
        auto label = r.adjusted(36, 0, -27, 0);
        const auto note = item.text.section(u'\n', 1);
        auto font = item.font;
        const auto draw = [&](QRect box, const QString& s, QColor color, Qt::Alignment align = Qt::AlignLeft,
                              Qt::TextElideMode elide = Qt::ElideRight) {
            p->setFont(font);
            p->setPen(color);
            p->drawText(box, align | Qt::AlignVCenter, p->fontMetrics().elidedText(s, elide, box.width()));
        };
        if (branch) font.setWeight(QFont::DemiBold);
        draw(note.isEmpty() ? label : label.adjusted(0, 0, 0, -17), item.text.section(u'\n', 0, 0), ink);
        font.setWeight(QFont::Normal);
        font.setPixelSize(11);
        if (!note.isEmpty()) draw(label.adjusted(0, 19, 0, 0), note, muted, Qt::AlignLeft, Qt::ElideMiddle);
        if (action->property("trayGlyph").toInt() == static_cast<int>(Glyph::Theme))
            draw(label.adjusted(70, 0, 0, 0), text(look->label), muted, Qt::AlignRight);
        p->translate(r.right()-15, r.center().y());
        p->setPen(QPen(item.checked ? accent : muted, 1.6, Qt::SolidLine, Qt::RoundCap, Qt::RoundJoin));
        if (item.checked) p->drawPolyline(QPolygonF{{-6,0},{-3,3},{4,-4}});
        else if (branch) p->drawPolyline(QPolygonF{{-2,-4},{2,0},{-2,4}});
        p->restore();
    }
};
}

TrayMenu::TrayMenu()
{
    auto* style = new TrayStyle;
    style->setParent(this);
    setStyle(style);
    auto face = font();
    face.setPixelSize(13);
    setFont(face);

    showAll = addAction(QString{});
    mark(showAll, Glyph::All);
    addSeparator();
    auto* themes = addMenu(QString{});
    themes->setStyle(style);
    mark(themes->menuAction(), Glyph::Theme);
    auto* choices = new QActionGroup(themes);
    for (int i = 0; i < static_cast<int>(std::size(looks)); ++i)
    {
        auto* choice = themes->addAction(QString{});
        choice->setCheckable(true);
        choice->setData(i);
        mark(choice, Glyph::Swatch);
        choices->addAction(choice);
    }
    connect(choices, &QActionGroup::triggered, this, [this](QAction* action) {
        if (!setProductTheme(QString::fromLatin1(looks[action->data().toInt()].id)))
            QToolTip::showText(QCursor::pos(), text("Could not save theme."), this);
    });
    addSeparator();
    closeAll = addAction(QString{});
    mark(closeAll, Glyph::Close);

    connect(this, &QMenu::aboutToShow, this, [this, themes, style] {
        const auto selected = currentProductTheme();
        for (auto* choice : themes->actions())
        {
            const auto& look = looks[choice->data().toInt()];
            choice->setText(text(look.label));
            const bool current = selected == QLatin1StringView(look.id);
            choice->setChecked(current);
            if (current) style->look = &look;
        }
        themes->setTitle(text("Theme"));
        showAll->setText(text("Show All"));
        closeAll->setText(text("Close All"));
    });
}

QMenu* TrayMenu::insertRole(const QString& label, bool launcher)
{
    auto* menu = new QMenu(label, this);
    menu->setStyle(style());
    mark(menu->menuAction(), launcher ? Glyph::App : Glyph::Display);
    mark(menu->addAction(QString{}), Glyph::Show);
    if (!launcher) mark(menu->addAction(QString{}), Glyph::Deploy);
    menu->addSeparator();
    mark(menu->addAction(QString{}), Glyph::Close);
    insertMenu(showAll, menu);
    return menu;
}

void TrayMenu::clearRoles()
{
    for (auto* action : actions())
    {
        if (action == showAll) break;
        auto* role = action->menu();
        removeAction(action);
        role->deleteLater();
    }
}
}
