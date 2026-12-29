import 'package:flutter/material.dart';
import '../../core/i18n/app_localizations.dart';
import '../../core/theme/app_theme.dart';

/// Clean white surface card with restrained hairline border (zero drop shadow).
class SurfaceCard extends StatelessWidget {
  final Widget child;
  final EdgeInsetsGeometry padding;
  final EdgeInsetsGeometry? margin;
  final Color color;
  final Color? borderColor;
  final VoidCallback? onTap;

  const SurfaceCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(16),
    this.margin,
    this.color = AppColors.surface,
    this.borderColor,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final radius = BorderRadius.circular(AppRadius.lg);
    final content = Container(
      padding: padding,
      decoration: BoxDecoration(
        color: color,
        borderRadius: radius,
        border: Border.all(color: borderColor ?? AppColors.border),
      ),
      child: child,
    );

    final wrapped = onTap == null
        ? content
        : Material(
            color: Colors.transparent,
            borderRadius: radius,
            child: InkWell(
              onTap: onTap,
              borderRadius: radius,
              child: content,
            ),
          );

    if (margin != null) {
      return Padding(padding: margin!, child: wrapped);
    }
    return wrapped;
  }
}

/// Restrained semantic status pill.
class StatusBadge extends StatelessWidget {
  final String label;
  final Color textColor;
  final Color backgroundColor;
  final Color? borderColor;
  final bool showDot;

  const StatusBadge({
    super.key,
    required this.label,
    required this.textColor,
    required this.backgroundColor,
    this.borderColor,
    this.showDot = false,
  });

  factory StatusBadge.success(String label, {bool showDot = false}) => StatusBadge(
        label: label,
        textColor: AppColors.success,
        backgroundColor: AppColors.successBg,
        borderColor: AppColors.successBorder,
        showDot: showDot,
      );

  factory StatusBadge.warning(String label, {bool showDot = false}) => StatusBadge(
        label: label,
        textColor: AppColors.warning,
        backgroundColor: AppColors.warningBg,
        borderColor: AppColors.warningBorder,
        showDot: showDot,
      );

  factory StatusBadge.danger(String label, {bool showDot = false}) => StatusBadge(
        label: label,
        textColor: AppColors.danger,
        backgroundColor: AppColors.dangerBg,
        borderColor: AppColors.dangerBorder,
        showDot: showDot,
      );

  factory StatusBadge.neutral(String label, {bool showDot = false}) => StatusBadge(
        label: label,
        textColor: AppColors.textSecondary,
        backgroundColor: AppColors.surfaceSubtle,
        borderColor: AppColors.border,
        showDot: showDot,
      );

  factory StatusBadge.info(String label, {bool showDot = false}) => StatusBadge(
        label: label,
        textColor: AppColors.primary,
        backgroundColor: AppColors.primaryTint,
        borderColor: AppColors.infoBorder,
        showDot: showDot,
      );

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
      decoration: BoxDecoration(
        color: backgroundColor,
        borderRadius: BorderRadius.circular(AppRadius.sm),
        border: Border.all(color: borderColor ?? backgroundColor),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (showDot) ...[
            Container(
              width: 6,
              height: 6,
              decoration: BoxDecoration(
                color: textColor,
                shape: BoxShape.circle,
              ),
            ),
            const SizedBox(width: 6),
          ],
          Flexible(
            child: Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w600,
                color: textColor,
                letterSpacing: 0.1,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Recessed segmented control (Apple/Linear style) for 2–3 options.
class SegmentedControl<T> extends StatelessWidget {
  final List<SegmentedOption<T>> options;
  final T value;
  final ValueChanged<T> onChanged;
  final EdgeInsetsGeometry padding;

  const SegmentedControl({
    super.key,
    required this.options,
    required this.value,
    required this.onChanged,
    this.padding = const EdgeInsets.all(3),
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: padding,
      decoration: BoxDecoration(
        color: const Color(0xFFE9ECEF),
        borderRadius: BorderRadius.circular(AppRadius.md),
      ),
      child: Row(
        children: options.map((opt) {
          final selected = opt.value == value;
          return Expanded(
            child: GestureDetector(
              onTap: () => onChanged(opt.value),
              behavior: HitTestBehavior.opaque,
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 160),
                curve: Curves.easeOut,
                padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 6),
                decoration: BoxDecoration(
                  color: selected ? AppColors.surface : Colors.transparent,
                  borderRadius: BorderRadius.circular(AppRadius.md - 2),
                  border: selected
                      ? Border.all(color: AppColors.border, width: 0.8)
                      : null,
                ),
                child: Text(
                  opt.label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
                    color: selected ? AppColors.textPrimary : AppColors.textSecondary,
                  ),
                ),
              ),
            ),
          );
        }).toList(),
      ),
    );
  }
}

class SegmentedOption<T> {
  final T value;
  final String label;
  const SegmentedOption({required this.value, required this.label});
}

/// Clean section header used above grouped lists.
class SectionHeader extends StatelessWidget {
  final String title;
  final Widget? trailing;

  const SectionHeader({
    super.key,
    required this.title,
    this.trailing,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(left: 2, right: 2, bottom: 8),
      child: Row(
        children: [
          Expanded(
            child: Text(
              title.toUpperCase(),
              style: AppTextStyles.sectionTitle,
            ),
          ),
          if (trailing != null) trailing!,
        ],
      ),
    );
  }
}

/// Compact initials circle avatar for staff and profile rows.
class InitialsAvatar extends StatelessWidget {
  final String name;
  final double size;
  final Color backgroundColor;
  final Color foregroundColor;

  const InitialsAvatar({
    super.key,
    required this.name,
    this.size = 40,
    this.backgroundColor = AppColors.primaryTint,
    this.foregroundColor = AppColors.primary,
  });

  String _computeInitials(String raw) {
    final parts = raw
        .trim()
        .split(RegExp(r'\s+'))
        .where((p) => p.isNotEmpty)
        .toList();
    if (parts.isEmpty) return '?';
    if (parts.length == 1) return parts.first.substring(0, 1).toUpperCase();
    return '${parts.first[0]}${parts.last[0]}'.toUpperCase();
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: backgroundColor,
        shape: BoxShape.circle,
        border: Border.all(color: AppColors.infoBorder, width: 0.8),
      ),
      child: Text(
        _computeInitials(name),
        style: TextStyle(
          fontSize: size * 0.36,
          fontWeight: FontWeight.w700,
          color: foregroundColor,
          letterSpacing: 0.2,
        ),
      ),
    );
  }
}

/// Settings-style list row inside a grouped SurfaceCard.
class SettingsListRow extends StatelessWidget {
  final IconData icon;
  final String title;
  final String? subtitle;
  final Widget? trailing;
  final VoidCallback? onTap;
  final Color? iconColor;
  final Color? titleColor;
  final Color? iconBgColor;

  const SettingsListRow({
    super.key,
    required this.icon,
    required this.title,
    this.subtitle,
    this.trailing,
    this.onTap,
    this.iconColor,
    this.titleColor,
    this.iconBgColor,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
        child: Row(
          children: [
            Container(
              width: 34,
              height: 34,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: iconBgColor ?? AppColors.surfaceSubtle,
                borderRadius: BorderRadius.circular(AppRadius.sm + 2),
                border: Border.all(color: AppColors.border, width: 0.6),
              ),
              child: Icon(icon, size: 18, color: iconColor ?? AppColors.textSecondary),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                      color: titleColor ?? AppColors.textPrimary,
                    ),
                  ),
                  if (subtitle != null && subtitle!.isNotEmpty) ...[
                    const SizedBox(height: 1),
                    Text(
                      subtitle!,
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.textMuted,
                      ),
                    ),
                  ],
                ],
              ),
            ),
            if (trailing != null) ...[
              const SizedBox(width: 8),
              trailing!,
            ] else if (onTap != null) ...[
              const Icon(Icons.chevron_right_rounded, size: 20, color: AppColors.textMuted),
            ],
          ],
        ),
      ),
    );
  }
}

/// Thin inline alert strip (replaces bulky colored boxes).
class NoticeBanner extends StatelessWidget {
  final IconData icon;
  final String message;
  final Color accentColor;
  final Color backgroundColor;
  final Color borderColor;
  final VoidCallback? onTap;
  final Widget? trailing;

  const NoticeBanner({
    super.key,
    required this.icon,
    required this.message,
    required this.accentColor,
    required this.backgroundColor,
    required this.borderColor,
    this.onTap,
    this.trailing,
  });

  factory NoticeBanner.warning(String message, {VoidCallback? onTap, Widget? trailing}) =>
      NoticeBanner(
        icon: Icons.info_outline_rounded,
        message: message,
        accentColor: AppColors.warning,
        backgroundColor: AppColors.warningBg,
        borderColor: AppColors.warningBorder,
        onTap: onTap,
        trailing: trailing,
      );

  factory NoticeBanner.danger(String message, {VoidCallback? onTap, Widget? trailing}) =>
      NoticeBanner(
        icon: Icons.wifi_off_rounded,
        message: message,
        accentColor: AppColors.danger,
        backgroundColor: AppColors.dangerBg,
        borderColor: AppColors.dangerBorder,
        onTap: onTap,
        trailing: trailing,
      );

  @override
  Widget build(BuildContext context) {
    final child = Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: backgroundColor,
        borderRadius: BorderRadius.circular(AppRadius.md),
        border: Border.all(color: borderColor),
      ),
      child: Row(
        children: [
          Icon(icon, size: 17, color: accentColor),
          const SizedBox(width: 9),
          Expanded(
            child: Text(
              message,
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w500,
                color: accentColor,
                height: 1.35,
              ),
            ),
          ),
          if (trailing != null) ...[
            const SizedBox(width: 6),
            trailing!,
          ] else if (onTap != null) ...[
            const SizedBox(width: 4),
            Icon(Icons.chevron_right_rounded, size: 18, color: accentColor),
          ],
        ],
      ),
    );

    if (onTap == null) return child;
    return Material(
      color: Colors.transparent,
      borderRadius: BorderRadius.circular(AppRadius.md),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(AppRadius.md),
        child: child,
      ),
    );
  }
}

/// Clean bottom-bordered empty state inside a white surface card.
class EmptyStateCard extends StatelessWidget {
  final IconData icon;
  final String title;
  final String? message;

  const EmptyStateCard({
    super.key,
    required this.icon,
    required this.title,
    this.message,
  });

  @override
  Widget build(BuildContext context) {
    return SurfaceCard(
      padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 32),
      child: Column(
        children: [
          Container(
            width: 48,
            height: 48,
            decoration: BoxDecoration(
              color: AppColors.surfaceSubtle,
              shape: BoxShape.circle,
              border: Border.all(color: AppColors.border),
            ),
            child: Icon(icon, size: 22, color: AppColors.textMuted),
          ),
          const SizedBox(height: 12),
          Text(
            title,
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w600,
              color: AppColors.textPrimary,
            ),
          ),
          if (message != null && message!.isNotEmpty) ...[
            const SizedBox(height: 4),
            Text(
              message!,
              textAlign: TextAlign.center,
              style: AppTextStyles.caption,
            ),
          ],
        ],
      ),
    );
  }
}

/// Compact reusable language switcher built on SegmentedControl.
class LanguageSegmentedControl extends StatelessWidget {
  final AppLang current;
  final ValueChanged<AppLang> onChanged;

  const LanguageSegmentedControl({
    super.key,
    required this.current,
    required this.onChanged,
  });

  @override
  Widget build(BuildContext context) {
    return SegmentedControl<AppLang>(
      value: current,
      onChanged: onChanged,
      options: AppLang.values
          .map((l) => SegmentedOption(value: l, label: l.nativeLabel))
          .toList(),
    );
  }
}

/// Clean AppBar bottom hairline.
class AppBarHairline extends StatelessWidget implements PreferredSizeWidget {
  const AppBarHairline({super.key});

  @override
  Size get preferredSize => const Size.fromHeight(1);

  @override
  Widget build(BuildContext context) {
    return const Divider(height: 1, thickness: 1, color: AppColors.border);
  }
}
