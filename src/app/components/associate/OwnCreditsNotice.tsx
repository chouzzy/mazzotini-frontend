'use client';

import { Box, Flex, Icon, Link, Text } from '@chakra-ui/react';
import NextLink from 'next/link';
import { PiArrowRight, PiWallet } from 'react-icons/pi';

/** Aviso ao associado de que ele também tem créditos próprios, com o caminho para eles. */
export function OwnCreditsNotice({ count }: { count: number }) {
    return (
        <Link as={NextLink} href="/processos" _hover={{ textDecoration: 'none' }} w="100%">
            <Flex
                w="100%" p={4} borderRadius="lg" gap={4} align="center"
                bg="brand.800" _hover={{ bg: 'brand.700' }} transition="all 0.15s"
            >
                <Icon as={PiWallet} color="white" boxSize={7} flexShrink={0} />
                <Box flex={1} minW={0}>
                    <Text fontWeight="bold" color="white" mb="2px">
                        Você também tem créditos próprios
                    </Text>
                    <Text fontSize="sm" color="whiteAlpha.700">
                        {count === 1 ? 'Veja o seu processo' : `Veja os seus ${count} processos`} em "Meus Processos".
                    </Text>
                </Box>
                <Icon as={PiArrowRight} color="white" boxSize={5} flexShrink={0} />
            </Flex>
        </Link>
    );
}
