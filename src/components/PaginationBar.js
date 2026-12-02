import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { fonts } from '../theme/typography';

function buildPageNumbers(currentPage, lastPage) {
    if (lastPage <= 5) {
        return Array.from({ length: lastPage }, (_, i) => i + 1);
    }

    const pages = [1];
    const start = Math.max(2, currentPage - 1);
    const end = Math.min(lastPage - 1, currentPage + 1);

    if (start > 2) pages.push('ellipsis-left');
    for (let p = start; p <= end; p += 1) {
        pages.push(p);
    }
    if (end < lastPage - 1) pages.push('ellipsis-right');
    pages.push(lastPage);

    return pages;
}

export default function PaginationBar({
    page = 1,
    lastPage = 1,
    totalCount = 0,
    currentCount = 0,
    perPage = 10,
    loading = false,
    onPageChange,
    itemLabel = 'items',
}) {
    if (totalCount <= 0 || currentCount <= 0) return null;

    const from = (page - 1) * perPage + 1;
    const to = Math.min(totalCount, from + currentCount - 1);
    const pageItems = buildPageNumbers(page, lastPage);

    const goToPage = (target) => {
        if (loading || target < 1 || target > lastPage || target === page) return;
        if (onPageChange) onPageChange(target);
    };

    return (
        <View style={styles.wrap}>
            <Text style={styles.summaryText}>
                Showing {from}–{to} of {totalCount} {itemLabel}
            </Text>

            {lastPage > 1 ? (
                <View style={styles.bar}>
                    <TouchableOpacity
                        activeOpacity={0.75}
                        disabled={loading || page <= 1}
                        style={[styles.navBtn, page <= 1 && styles.navBtnDisabled]}
                        onPress={() => goToPage(page - 1)}
                    >
                        <Ionicons
                            name="chevron-back"
                            size={16}
                            color={page <= 1 ? '#CBD5E1' : colors.primary}
                        />
                    </TouchableOpacity>

                    <View style={styles.pagesRow}>
                        {pageItems.map((item) => {
                            if (typeof item !== 'number') {
                                return (
                                    <Text key={item} style={styles.ellipsis}>
                                        •••
                                    </Text>
                                );
                            }
                            const active = item === page;
                            return (
                                <TouchableOpacity
                                    key={item}
                                    activeOpacity={0.8}
                                    disabled={loading}
                                    style={[styles.pageBtn, active && styles.pageBtnActive]}
                                    onPress={() => goToPage(item)}
                                >
                                    {active && loading ? (
                                        <ActivityIndicator size="small" color={colors.white} />
                                    ) : (
                                        <Text style={[styles.pageText, active && styles.pageTextActive]}>
                                            {item}
                                        </Text>
                                    )}
                                </TouchableOpacity>
                            );
                        })}
                    </View>

                    <TouchableOpacity
                        activeOpacity={0.75}
                        disabled={loading || page >= lastPage}
                        style={[styles.navBtn, page >= lastPage && styles.navBtnDisabled]}
                        onPress={() => goToPage(page + 1)}
                    >
                        <Ionicons
                            name="chevron-forward"
                            size={16}
                            color={page >= lastPage ? '#CBD5E1' : colors.primary}
                        />
                    </TouchableOpacity>
                </View>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: {
        alignItems: 'center',
        paddingHorizontal: 20,
        marginTop: 8,
        marginBottom: 16,
    },
    summaryText: {
        fontSize: 12,
        fontFamily: fonts.medium,
        color: colors.muted,
        marginBottom: 10,
        textAlign: 'center',
    },
    bar: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.white,
        borderRadius: 16,
        paddingHorizontal: 8,
        paddingVertical: 6,
        borderWidth: 1,
        borderColor: 'rgba(15, 23, 42, 0.06)',
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.06,
        shadowRadius: 10,
        elevation: 3,
        gap: 6,
    },
    navBtn: {
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: '#EFF6FF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    navBtnDisabled: {
        backgroundColor: colors.background,
    },
    pagesRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    pageBtn: {
        minWidth: 36,
        height: 36,
        paddingHorizontal: 8,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    pageBtnActive: {
        backgroundColor: colors.primary,
        shadowColor: colors.primary,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 4,
        elevation: 3,
    },
    pageText: {
        fontSize: 13,
        fontFamily: fonts.bold,
        color: colors.muted,
    },
    pageTextActive: {
        color: colors.white,
    },
    ellipsis: {
        fontSize: 10,
        color: colors.muted,
        paddingHorizontal: 4,
    },
});
