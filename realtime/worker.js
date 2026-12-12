const origin = 'https://ruqinga.github.io';
const upstream = 'https://movilidad.alicante.es/ajax/asm-map/popup/bus-stop/';
const ttl = 25;
// Municipal bus-stop IDs from Alicante se mueve /asmpois, 2026-11-30.
const stopCatalog = new Set(`
1490 1491 1492 1493 1494 1495 1496 1497 1498 1499 1500 1501 1502 1503 1504 1505 1506 1507 1508
1509 1510 1511 1512 1513 1514 1515 1516 1517 1518 1519 1520 1521 1522 1523 1524 1525 1526 1527
1528 1529 1530 1531 1532 1533 1534 1535 1536 1537 1538 1539 1540 1541 1542 1543 1544 1545 1546
1547 1548 1549 1550 1551 1552 1553 1554 1555 1556 1557 1558 1559 1560 1561 1562 1563 1564 1565
1566 1567 1568 1569 1570 1571 1572 1573 1574 1575 1576 1577 1578 1579 1580 1581 1582 1583 1584
1585 1586 1587 1588 1589 1590 1591 1592 1593 1594 1595 1596 1597 1598 1599 1600 1601 1602 1603
1604 1605 1606 1607 1608 1609 1610 1611 1612 1613 1614 1615 1616 1617 1618 1619 1620 1621 1622
1623 1624 1625 1626 1627 1628 1629 1630 1631 1632 1633 1634 1635 1636 1637 1638 1639 1640 1641
1642 1643 1644 1645 1646 1647 1648 1649 1650 1651 1652 1653 1654 1655 1656 1657 1658 1659 1660
1661 1662 1663 1664 1665 1666 1667 1668 1669 1670 1671 1672 1673 1674 1675 1676 1677 1678 1679
1680 1681 1682 1683 1684 1685 1686 1687 1688 1689 1690 1691 1692 1693 1694 1695 1696 1697 1698
1699 1700 1701 1702 1703 1704 1705 1706 1707 1708 1709 1710 1711 1712 1713 1714 1715 1716 1717
1718 1719 1720 1721 1722 1723 1724 1725 1726 1727 1728 1729 1730 1731 1732 1733 1734 1735 1736
1737 1738 1739 1740 1741 1742 1743 1744 1745 1746 1747 1748 1749 1750 1751 1752 1753 1754 1755
1756 1757 1758 1759 1760 1761 1762 1763 1764 1765 1766 1767 1768 1769 1770 1771 1772 1773 1774
1775 1776 1777 1778 1779 1780 1781 1782 1783 1784 1785 1786 1787 1788 1789 1790 1791 1792 1793
1794 1795 1796 1797 1798 1799 1800 1801 1802 1803 1804 1805 1806 1807 1808 1809 1810 1811 1812
1813 1814 1815 1816 1817 1818 1819 1820 1821 1822 1823 1824 1825 1826 1827 1828 1829 1830 1831
1832 1833 1834 1835 1836 1837 1838 1839 1840 1841 1842 1843 1844 1845 1846 1847 1848 1849 1850
1851 1852 1853 1854 1855 1856 1857 1858 1859 1860 1861 1862 1863 1864 1865 1866 1867 1868 1869
1870 1871 1872 1873 1874 1875 1876 1877 1878 1879 1880 1881 1882 1883 1884 1885 1886 1887 1888
1889 1890 1891 1892 1893 1894 1895 1896 1897 1898 1899 1900 1901 1902 1903 1904 1905 1906 1907
1908 1909 1910 1911 1912 1913 1914 1915 1916 1917 1918 1919 1920 1921 1922 1923 1924 1925 1926
1927 1928 1929 1930 1931 1932 1933 1934 1935 1936 1937 1938 1939 1940 1941 1942 1943 1944 1945
1946 1947 1948 1949 1950 1951 1952 1953 1954 1955 1956 1957 1958 1959 1960 1961 1962 1963 1964
1965 1966 1967 1968 1969 1970 1971 1972 1973 1974 1975 1976 1977 1978 1979 1980 1981 1982 1983
1984 1985 1986 1987 1988 1989 1990 1991 1992 1993 1994 1995 1996 1997 1998 1999 2000 2001 2002
2003 2004 2005 2006 2007 2008 2009 2010 2011 2012 2013 2014 2015 2016 2017 2018 2019 2020 2021
2022 2023 2024 2025 2026 2027 2028 2029 2030 2031 2032 2033 2034 2035 2036 2037 2038 2039 2040
2041 2042 2043 2044 2045 2046 2047 2048 2049 2050 2051 2052 2053 2054 2055 2056 2057 2058 2059
2060 2061 2062 2063 2064 2065 2066 2067 2068 2069 2070 2071 2072 2073 2074 2075 2076 2077 2078
2079 2080 2081 2082 2083 2084 2085 2086 2087 2088 2089 2090 2091 2092 2093 2094 2095 2096 2097
2098 2099 2100 2101 2102 2103 2104 2105 2106 2107 2108 2109 2110 2111 2112 2113 2114 2115 2116
2117 2118 2119 2120 2121 2122 2123 2124 2125 2126 2127 2128 2129 2130 2131 2132 2133 2134 2135
2136 2137 2138 2139 2140 2141 2142 2143 2144 2250 2251 2252 2253 2254 2258 2259 2319 2345 2346
2347 2348 2349 2350 2351 2352 2353 2429 2430 2431 2432 2443 2444 2445 2446 2447 2448 2449 2450
2451 2452 2453 2454 2455 2456 2467 2470 2576 2577 3089 3258 3259 3260
`.trim().split(/\s+/));


const plain = html => html.replace(/<[^>]*>/g, '').replace(/&(?:amp|nbsp|quot|#39);/g, entity =>
  ({'&amp;': '&', '&nbsp;': ' ', '&quot;': '"', '&#39;': "'"})[entity]).trim();

export function parseArrivals(content) {
  const tbody = content.match(/<tbody\b[^>]*>([\s\S]*?)<\/tbody>/i)?.[1];
  const arrivals = [];
  for (const row of (tbody || '').matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const [line, destination, eta] = [...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)]
      .map(cell => plain(cell[1]));
    const minutes = eta?.match(/(\d+)\s+minutos?/i);
    const seconds = eta?.match(/(\d+)\s+segundos?/i);
    if (line && destination && (minutes || seconds)) {
      arrivals.push({line, destination, seconds: Number(minutes?.[1] || 0) * 60 + Number(seconds?.[1] || 0)});
    }
  }
  if (!arrivals.length && !/No hay tiempos de llegada disponibles/i.test(plain(content))) {
    throw new Error('Unrecognized arrivals response');
  }
  return arrivals.sort((a, b) => a.seconds - b.seconds);
}

function json(value, status = 200, maxAge = 0) {
  return Response.json(value, {status, headers: {
    'Access-Control-Allow-Origin': origin,
    'Cache-Control': maxAge ? 'public, max-age=' + maxAge : 'no-store'
  }});
}

async function read(id) {
  let phase = 'fetch';
  let upstreamStatus;
  const startedAt = Date.now();
  try {
    const response = await fetch(upstream + id, {
      signal: AbortSignal.timeout(6000), redirect: 'manual', headers: {Accept: 'application/json'}
    });
    upstreamStatus = response.status;
    phase = 'http';
    if (!response.ok) throw new Error('Upstream HTTP ' + response.status);
    phase = 'json';
    const payload = await response.json();
    phase = 'parse';
    return {checkedAt: new Date().toISOString(), arrivals: parseArrivals(payload.content)};
  } catch (error) {
    console.error('bus_upstream_failed', {
      stopId: id, phase, upstreamStatus, elapsedMs: Date.now() - startedAt,
      errorName: error.name, errorMessage: error.message
    });
    throw error;
  }
}

// Expand a Google Maps share link (maps.app.goo.gl) so the app can read the route's stops.
// Only Google short links are followed, and only a Google Maps address is returned.
const shortHosts = new Set(['maps.app.goo.gl', 'goo.gl', 'g.co']);
const googleMaps = url => /(^|\.)google\.[a-z.]+$/.test(url.hostname) && url.pathname.startsWith('/maps');
async function expand(link) {
  let current;
  try { current = new URL(link); } catch { return null; }
  if (current.protocol !== 'https:' || !shortHosts.has(current.hostname)) return null;
  for (let hop = 0; hop < 5; hop++) {
    if (googleMaps(current)) return current.href;
    if (!shortHosts.has(current.hostname) && !/(^|\.)google\.[a-z.]+$/.test(current.hostname)) return null;
    const response = await fetch(current, {redirect: 'manual', signal: AbortSignal.timeout(5000),
      headers: {'User-Agent': 'Mozilla/5.0 (compatible; WanderMap)'}});
    const next = response.headers.get('location');
    if (!next) return null;
    current = new URL(next, current);
  }
  return googleMaps(current) ? current.href : null;
}

export default {
  async fetch(request, _env, context) {
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/api/expand') {
      const expanded = await expand(url.searchParams.get('url') || '').catch(() => null);
      return expanded ? json({url: expanded}, 200, 3600) : json({error: 'not_expandable'}, 422);
    }
    const id = url.pathname.match(/^\/api\/arrivals\/([1-9]\d{2,4})$/)?.[1];
    if (request.method !== 'GET' || !id || !stopCatalog.has(id)) return json({error: 'not_found'}, 404);

    const cache = globalThis.caches?.default;
    const key = new Request(url.origin + url.pathname);
    const cached = await cache?.match(key);
    if (cached) return cached;

    try {
      const result = await read(id);
      const response = json(result, 200, ttl);
      if (cache && context) context.waitUntil(cache.put(key, response.clone()));
      return response;
    } catch {
      return json({error: 'temporarily_unavailable'}, 503);
    }
  }
};
